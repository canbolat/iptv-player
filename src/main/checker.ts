import { net } from 'electron'
import { randomUUID } from 'crypto'
import { getSettings } from './store'
import { PlaylistScanner, parseXtreamUrl, verifyMedia } from '../shared/checker'
import type { CheckEvent, CheckOpts, CheckResult } from '../shared/types'

interface Run {
  id: string
  cancelled: boolean
  ctls: Set<AbortController>
}

const runs = new Map<string, Run>()
const PER_HOST = 2
const dec = new TextDecoder('utf-8')

const hostOf = (u: string) => { try { return new URL(u).host } catch { return u } }

function reasonOf(e: unknown): string {
  const m = (e as Error)?.message ?? String(e)
  if ((e as Error)?.name === 'AbortError' || /aborted/i.test(m)) return 'Zaman aşımı'
  if (/ERR_NAME_NOT_RESOLVED/.test(m)) return 'Alan adı çözülemedi (DNS)'
  if (/ERR_CONNECTION_REFUSED/.test(m)) return 'Bağlantı reddedildi'
  if (/ERR_CONNECTION_TIMED_OUT|ERR_TIMED_OUT/.test(m)) return 'Bağlantı zaman aşımı'
  if (/ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED|ERR_EMPTY_RESPONSE/.test(m)) return 'Bağlantı kesildi'
  if (/ERR_CERT|ERR_SSL/.test(m)) return 'SSL sertifika hatası'
  if (/ERR_ADDRESS_UNREACHABLE|ERR_NETWORK/.test(m)) return 'Sunucuya ulaşılamıyor'
  return m.replace(/^net::/, '').slice(0, 80)
}

interface Handle {
  res: Response
  ttfb: number
  ctl: AbortController
  rearm(ms: number): void
  close(): void
}

/** İstek açar; `ms` bağlantı/başlık süresi sınırıdır, `rearm` ile gövde okuma bütçesi değiştirilebilir. */
async function open(run: Run, url: string, ms: number, headers: Record<string, string> = {}): Promise<Handle> {
  if (run.cancelled) throw new Error('İptal edildi')
  const ctl = new AbortController()
  run.ctls.add(ctl)
  let timer = setTimeout(() => ctl.abort(), ms)
  const t0 = Date.now()
  const close = () => { clearTimeout(timer); run.ctls.delete(ctl); try { ctl.abort() } catch { /* yok say */ } }
  try {
    const res = await net.fetch(url, { headers: { 'User-Agent': getSettings().userAgent, ...headers }, signal: ctl.signal })
    return {
      res, ttfb: Date.now() - t0, ctl, close,
      rearm: (n: number) => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), n) }
    }
  } catch (e) {
    close()
    throw e
  }
}

function chunkReader(res: Response) {
  const reader = res.body?.getReader()
  const chunks: Buffer[] = []
  let n = 0
  let ended = !reader
  return {
    async next(): Promise<Buffer | null> {
      if (ended) return null
      const { done, value } = await reader!.read()
      if (done) { ended = true; return null }
      const b = Buffer.from(value)
      chunks.push(b); n += b.length
      return b
    },
    /** Toplam en az `target` bayt olana (veya akış bitene) kadar okur; şimdiye kadar okunanı döndürür. */
    async fill(target: number): Promise<Buffer> {
      while (!ended && n < target) await this.next()
      return Buffer.concat(chunks)
    }
  }
}

async function checkHls(run: Run, manifest: string, baseUrl: string, ms: number): Promise<{ ok: boolean; reason?: string }> {
  let text = manifest
  let base = baseUrl
  if (text.includes('#EXT-X-STREAM-INF')) {
    const lines = text.split(/\r?\n/)
    const i = lines.findIndex((l) => l.startsWith('#EXT-X-STREAM-INF'))
    const uri = lines.slice(i + 1).find((l) => l.trim() && !l.startsWith('#'))
    if (!uri) return { ok: false, reason: 'HLS ana listesinde akış yok' }
    base = new URL(uri.trim(), baseUrl).toString()
    const h = await open(run, base, ms)
    try {
      if (!h.res.ok) return { ok: false, reason: `HLS alt listesi: HTTP ${h.res.status}` }
      text = (await chunkReader(h.res).fill(256 * 1024)).toString('utf8')
    } finally { h.close() }
  }
  const seg = text.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('#'))
  if (!seg) return { ok: false, reason: 'HLS segment listesi boş' }
  const h = await open(run, new URL(seg, base).toString(), ms, { Range: 'bytes=0-8191' })
  try {
    if (!h.res.ok && h.res.status !== 206) return { ok: false, reason: `Segment: HTTP ${h.res.status}` }
    const b = await chunkReader(h.res).fill(2048)
    if (!b.length) return { ok: false, reason: 'Segment boş' }
    const v = verifyMedia(b, h.res.headers.get('content-type') || '')
    return v.ok || /AES|ENCRYPT/i.test(text) ? { ok: true } : { ok: false, reason: v.reason }
  } finally { h.close() }
}

/** Tek bir yayın adresinin gerçekten medya verisi sunup sunmadığını kontrol eder. */
async function checkStream(run: Run, url: string, ms: number): Promise<{ ok: boolean; reason?: string; ms?: number }> {
  const h = await open(run, url, ms)
  try {
    if (!h.res.ok) return { ok: false, reason: `HTTP ${h.res.status}`, ms: h.ttfb }
    const ct = h.res.headers.get('content-type') || ''
    const rd = chunkReader(h.res)
    const buf = await rd.fill(8192)
    if (/^#EXTM3U/.test(buf.toString('utf8', 0, 8))) {
      const full = (await rd.fill(256 * 1024)).toString('utf8')
      return { ...(await checkHls(run, full, url, ms)), ms: h.ttfb }
    }
    return { ...verifyMedia(buf, ct), ms: h.ttfb }
  } catch (e) {
    return { ok: false, reason: reasonOf(e) }
  } finally { h.close() }
}

async function checkAccount(run: Run, x: NonNullable<ReturnType<typeof parseXtreamUrl>>, ms: number) {
  const url = `${x.base}/player_api.php?username=${encodeURIComponent(x.user)}&password=${encodeURIComponent(x.pass)}`
  const h = await open(run, url, ms)
  try {
    if (!h.res.ok) return { error: `Panel: HTTP ${h.res.status}` }
    const text = (await chunkReader(h.res).fill(512 * 1024)).toString('utf8')
    let j: any
    try { j = JSON.parse(text) } catch { return { error: 'Panel JSON döndürmedi' } }
    const ui = j?.user_info
    if (!ui) return { error: 'Hesap bilgisi alınamadı' }
    if (String(ui.auth) === '0') return { error: 'Kimlik doğrulama başarısız' }
    const exp = ui.exp_date ? Number(ui.exp_date) : undefined
    return {
      ttfb: h.ttfb,
      account: {
        status: String(ui.status ?? '?'), expires: exp && Number.isFinite(exp) ? exp : undefined,
        maxConn: Number(ui.max_connections) || undefined, activeConn: Number(ui.active_cons) || undefined,
        trial: String(ui.is_trial) === '1'
      }
    }
  } finally { h.close() }
}

async function scanPlaylist(run: Run, r: CheckResult, url: string, opts: CheckOpts, ms: number): Promise<CheckResult> {
  const h = await open(run, url, ms)
  try {
    r.ms = r.ms ?? h.ttfb
    if (!h.res.ok) return { ...r, status: 'dead', reason: `HTTP ${h.res.status}` }
    const rd = chunkReader(h.res)
    const first = await rd.fill(8192)
    if (!first.length) return { ...r, status: 'dead', reason: 'Boş yanıt' }
    const head = first.toString('utf8', 0, 4096)

    if (!/#EXTM3U|#EXTINF/.test(head)) {
      const v = verifyMedia(first, h.res.headers.get('content-type') || '')
      return { ...r, kind: r.kind === 'unknown' ? 'stream' : r.kind, status: v.ok ? 'active' : 'dead', reason: v.reason }
    }
    if (/#EXT-X-(STREAM-INF|TARGETDURATION|MEDIA-SEQUENCE)/.test(head)) {
      const full = (await rd.fill(256 * 1024)).toString('utf8')
      const s = await checkHls(run, full, url, ms)
      return { ...r, kind: 'stream', status: s.ok ? 'active' : 'dead', reason: s.reason }
    }

    // Oynatma listesi: sayım için gövdeyi bütçe dahilinde oku
    const budget = Math.max(ms * 4, 30_000)
    h.rearm(budget)
    const sc = new PlaylistScanner()
    const td = new TextDecoder('utf-8')
    sc.push(td.decode(first, { stream: true }))
    let bytes = first.length
    let truncated = false
    if (opts.count) {
      try {
        for (let b = await rd.next(); b; b = await rd.next()) {
          sc.push(td.decode(b, { stream: true }))
          bytes += b.length
          if (bytes > 80 * 1024 * 1024 || run.cancelled) { truncated = true; break }
        }
      } catch (e) {
        if (run.cancelled) throw e
        truncated = true // bütçe doldu: elde olanla devam
      }
    }
    sc.end()
    if (sc.total === 0) return { ...r, kind: r.kind === 'unknown' ? 'playlist' : r.kind, status: 'dead', reason: 'Listede oynatılabilir kanal yok' }

    const out: CheckResult = {
      ...r, kind: r.kind === 'unknown' ? 'playlist' : r.kind, status: 'active',
      channels: sc.total, live: sc.live, vod: sc.vod, series: sc.series,
      reason: truncated ? 'Liste kısmen sayıldı' : undefined
    }
    h.close() // kalan indirmeyi bırak (derin kontrol sırasında bağlantı boşta kalmasın)

    if (opts.deep) {
      const samples = sc.pickSamples(3)
      if (samples.length) {
        let ok = 0
        for (const u of samples) if ((await checkStream(run, u, ms)).ok) ok++
        out.deep = { ok, total: samples.length }
        if (ok === 0) { out.status = 'dead'; out.reason = 'Örnek kanalların hiçbiri açılmadı' }
        else if (ok < samples.length) out.status = 'partial'
      }
    }
    return out
  } finally { h.close() }
}

async function checkOne(run: Run, id: number, link: { url: string; label?: string }, opts: CheckOpts): Promise<CheckResult> {
  const r: CheckResult = { id, url: link.url, label: link.label, host: hostOf(link.url), kind: 'unknown', status: 'checking' }
  const ms = Math.min(Math.max(opts.timeoutSec, 3), 60) * 1000
  try {
    const x = parseXtreamUrl(link.url)
    if (x) {
      r.kind = x.kind === 'stream' ? 'stream' : 'xtream'
      const t0 = Date.now()
      const a = await checkAccount(run, x, ms)
      if ('error' in a) return { ...r, status: 'dead', reason: a.error, ms: Date.now() - t0 }
      r.account = a.account
      r.ms = a.ttfb
      if (a.account.status.toLowerCase() !== 'active') return { ...r, status: 'dead', reason: `Hesap durumu: ${a.account.status}` }
      if (a.account.expires && a.account.expires * 1000 < Date.now()) return { ...r, status: 'dead', reason: 'Hesabın süresi dolmuş' }
      if (x.kind === 'api') return { ...r, status: 'active' }
      if (x.kind === 'stream') {
        const s = await checkStream(run, link.url, ms)
        return { ...r, status: s.ok ? 'active' : 'dead', reason: s.reason }
      }
    }
    return await scanPlaylist(run, r, link.url, opts, ms)
  } catch (e) {
    return { ...r, status: 'dead', reason: run.cancelled ? 'İptal edildi' : reasonOf(e) }
  }
}

export function startCheck(
  links: { url: string; label?: string }[], opts: CheckOpts, send: (e: CheckEvent) => void
): { runId: string } {
  const run: Run = { id: randomUUID(), cancelled: false, ctls: new Set() }
  runs.set(run.id, run)
  const conc = Math.min(Math.max(Math.floor(opts.concurrency) || 6, 1), 20)
  const todo = links
    .filter((l) => /^https?:\/\//i.test(l.url))
    .slice(0, 5000)
    .map((l, id) => ({ id, link: l, host: hostOf(l.url) }))
  const hostActive = new Map<string, number>()
  let active = 0

  const finish = () => {
    runs.delete(run.id)
    send({ type: 'done', runId: run.id, cancelled: run.cancelled })
  }

  const pump = () => {
    while (!run.cancelled && active < conc) {
      const i = todo.findIndex((t) => (hostActive.get(t.host) ?? 0) < PER_HOST)
      if (i < 0) break
      const [t] = todo.splice(i, 1)
      active++
      hostActive.set(t.host, (hostActive.get(t.host) ?? 0) + 1)
      checkOne(run, t.id, t.link, opts).then((result) => {
        send({ type: 'result', runId: run.id, result })
      }).finally(() => {
        active--
        hostActive.set(t.host, (hostActive.get(t.host) ?? 1) - 1)
        pump()
      })
    }
    if (active === 0 && (todo.length === 0 || run.cancelled)) finish()
  }
  setTimeout(pump, 0)
  return { runId: run.id }
}

export function cancelCheck(runId: string) {
  const run = runs.get(runId)
  if (!run) return
  run.cancelled = true
  for (const c of run.ctls) { try { c.abort() } catch { /* yok say */ } }
}
