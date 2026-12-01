import { classify } from './m3u.ts'
import type { CheckResult } from './types'

export interface ExtractedLink { url: string; label?: string }

const URL_RE = /https?:\/\/[^\s"'<>\u00a0]+/i

/** Serbest metinden (satır başına bir link, önünde isteğe bağlı açıklama) linkleri çıkarır. */
export function extractLinks(text: string): ExtractedLink[] {
  const seen = new Set<string>()
  const out: ExtractedLink[] = []
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#') || line.startsWith('//')) continue
    const m = URL_RE.exec(line)
    if (!m) continue
    const url = m[0].replace(/[),.;]+$/, '')
    const label = line.slice(0, m.index).replace(/[\s\-–|:;>]+$/, '').trim() || undefined
    if (seen.has(url)) continue
    seen.add(url)
    out.push({ url, label })
  }
  return out
}

export interface XtreamLink { base: string; user: string; pass: string; kind: 'playlist' | 'api' | 'stream' }

/** Xtream Codes linkinden sunucu ve kimlik bilgisini çıkarır (get.php, player_api.php veya /live/u/p/id). */
export function parseXtreamUrl(url: string): XtreamLink | null {
  let u: URL
  try { u = new URL(url) } catch { return null }
  const user = u.searchParams.get('username')
  const pass = u.searchParams.get('password')
  if (user && pass && /\/(get|player_api|panel_api|xmltv)\.php$/i.test(u.pathname)) {
    const prefix = u.pathname.replace(/\/[^/]+\.php$/i, '')
    return { base: u.origin + prefix, user, pass, kind: /get\.php$/i.test(u.pathname) ? 'playlist' : 'api' }
  }
  const m = /^(.*?)\/(?:live|movie|series)\/([^/]+)\/([^/]+)\/[^/]+$/i.exec(u.pathname)
  if (m) return { base: u.origin + m[1], user: decodeURIComponent(m[2]), pass: decodeURIComponent(m[3]), kind: 'stream' }
  return null
}

/** Büyük playlist'leri parça parça tarar: sayım ve örnek kanal seçimi (bellekte tutmadan). */
export class PlaylistScanner {
  extinf = 0
  live = 0
  vod = 0
  series = 0
  private rest = ''
  private reservoir: string[] = []
  private seenLive = 0
  private reservoirSize: number
  constructor(reservoirSize = 30) {
    this.reservoirSize = reservoirSize
  }

  get total() { return this.live + this.vod + this.series }

  push(chunk: string) {
    const parts = (this.rest + chunk).split('\n')
    this.rest = parts.pop() ?? ''
    for (const l of parts) this.line(l)
  }

  end() {
    if (this.rest) this.line(this.rest)
    this.rest = ''
  }

  private line(raw: string) {
    const t = raw.trim()
    if (!t) return
    if (t.startsWith('#EXTINF')) { this.extinf++; return }
    if (t.startsWith('#') || !/^[a-z]+:\/\//i.test(t)) return
    const kind = classify(t, '', '')
    if (kind === 'vod') this.vod++
    else if (kind === 'series') this.series++
    else {
      this.live++
      this.seenLive++
      if (this.reservoir.length < this.reservoirSize) this.reservoir.push(t)
      else {
        const j = Math.floor(Math.random() * this.seenLive)
        if (j < this.reservoirSize) this.reservoir[j] = t
      }
    }
  }

  /** Canlı kanallardan rastgele n örnek (http/https olanlar) */
  pickSamples(n: number): string[] {
    const pool = this.reservoir.filter((u) => /^https?:\/\//i.test(u))
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]]
    }
    return pool.slice(0, n)
  }
}

/** İlk baytlara bakarak bir yayının gerçekten medya verisi olup olmadığını anlar. */
export function verifyMedia(buf: Uint8Array, contentType = ''): { ok: boolean; reason?: string; format?: string } {
  if (buf.length === 0) return { ok: false, reason: 'Veri gelmedi' }
  const ct = contentType.toLowerCase()
  // MPEG-TS: 188 baytlık paketlerde 0x47 eşitleme baytı
  for (let i = 0; i < Math.min(188, buf.length); i++) {
    if (buf[i] === 0x47 && buf.length > i + 188 && buf[i + 188] === 0x47 && (buf.length <= i + 376 || buf[i + 376] === 0x47)) {
      return { ok: true, format: 'MPEG-TS' }
    }
  }
  const at = (off: number, s: string) => buf.length >= off + s.length && [...s].every((c, k) => buf[off + k] === c.charCodeAt(0))
  if (at(4, 'ftyp') || at(4, 'moov') || at(4, 'styp') || at(4, 'moof')) return { ok: true, format: 'MP4' }
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { ok: true, format: 'MKV/WebM' }
  if (at(0, 'FLV')) return { ok: true, format: 'FLV' }
  if (at(0, 'OggS')) return { ok: true, format: 'Ogg' }
  // Metin mi? (hata sayfası, JSON, oturum açma sayfası). UTF-8 çözülür; kontrol karakteri/bozuk karakter azsa metindir.
  const str = new TextDecoder('utf-8').decode(buf.subarray(0, 512))
  let bad = 0
  for (const ch of str) {
    const c = ch.charCodeAt(0)
    if (ch === '\uFFFD' || (c < 32 && c !== 9 && c !== 10 && c !== 13)) bad++
  }
  if (bad <= Math.max(1, str.length * 0.02)) {
    const t = str.trim()
    if (t.startsWith('<')) return { ok: false, reason: 'HTML sayfası döndü' }
    if (t.startsWith('{') || t.startsWith('[')) return { ok: false, reason: 'JSON/hata yanıtı döndü' }
    return { ok: false, reason: `Metin döndü: ${t.slice(0, 30)}` }
  }
  if (/^(video|audio)\//.test(ct) && buf.length >= 512) return { ok: true, format: ct }
  if (buf.length >= 1024) return { ok: true, format: 'bilinmeyen biçim' }
  return { ok: false, reason: 'Veri çok kısa veya bozuk' }
}

export type SortKey = 'smart' | 'speed' | 'channels' | 'expiry' | 'name'

const RANK: Record<CheckResult['status'], number> = { active: 0, partial: 1, checking: 2, pending: 3, dead: 4 }
const ratio = (r: CheckResult) => (r.deep && r.deep.total > 0 ? r.deep.ok / r.deep.total : 1)
const asc = (a?: number, b?: number) => (a ?? Infinity) - (b ?? Infinity)
const desc = (a?: number, b?: number) => (b ?? -Infinity) - (a ?? -Infinity)

/** Sonuçları sıralar; her zaman aktifler üstte, pasifler altta. */
export function sortResults(list: CheckResult[], key: SortKey): CheckResult[] {
  const by: Record<SortKey, (a: CheckResult, b: CheckResult) => number> = {
    smart: (a, b) => ratio(b) - ratio(a) || asc(a.ms, b.ms),
    speed: (a, b) => asc(a.ms, b.ms),
    channels: (a, b) => desc(a.channels, b.channels),
    expiry: (a, b) => desc(a.account?.expires, b.account?.expires),
    name: (a, b) => (a.label || a.host).localeCompare(b.label || b.host, 'tr')
  }
  return [...list].sort((a, b) => RANK[a.status] - RANK[b.status] || by[key](a, b) || a.id - b.id)
}

const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`

export function toCsv(list: CheckResult[]): string {
  const head = ['Durum', 'Tür', 'Etiket', 'Adres', 'Yanıt (ms)', 'Kanal', 'Film', 'Dizi', 'Hesap', 'Bitiş', 'Bağlantı', 'Örnek', 'Neden']
  const status = { active: 'Aktif', partial: 'Kısmen', dead: 'Pasif', pending: 'Bekliyor', checking: 'Denetleniyor' }
  const rows = list.map((r) => [
    status[r.status], r.kind, r.label ?? '', r.url, r.ms ?? '', r.channels ?? '', r.vod ?? '', r.series ?? '',
    r.account?.status ?? '', r.account?.expires ? new Date(r.account.expires * 1000).toISOString().slice(0, 10) : '',
    r.account ? `${r.account.activeConn ?? 0}/${r.account.maxConn ?? '?'}` : '',
    r.deep ? `${r.deep.ok}/${r.deep.total}` : '', r.reason ?? ''
  ])
  return '\uFEFF' + [head, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n')
}

/** Aktif linkleri (sıralı) metin olarak üretir; kısmen çalışanlar dahil edilebilir. */
export function activeLinksText(list: CheckResult[], opts: { partial?: boolean; comments?: boolean } = {}): string {
  const ok = list.filter((r) => r.status === 'active' || (opts.partial && r.status === 'partial'))
  return ok.map((r) => {
    if (!opts.comments) return r.url
    const bits = [r.label, r.ms != null ? `${r.ms} ms` : '', r.channels ? `${r.channels} kanal` : '',
      r.account?.expires ? `bitiş ${new Date(r.account.expires * 1000).toISOString().slice(0, 10)}` : ''].filter(Boolean)
    return `# ${bits.join(' · ')}\n${r.url}`
  }).join('\n')
}
