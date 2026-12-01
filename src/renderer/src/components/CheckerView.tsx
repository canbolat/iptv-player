import { useMemo, useState } from 'react'
import { toast } from '../toast'
import { activeLinksText, parseXtreamUrl, sortResults, toCsv } from '../../../shared/checker'
import type { SortKey } from '../../../shared/checker'
import type { CheckResult } from '../../../shared/types'
import { useStore } from '../store'

const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

const BADGE: Record<CheckResult['status'], { text: string; cls: string }> = {
  active: { text: 'Aktif', cls: 'bg-emerald-500/20 text-emerald-400' },
  partial: { text: 'Kısmen', cls: 'bg-amber-500/20 text-amber-400' },
  dead: { text: 'Pasif', cls: 'bg-red-500/20 text-red-400' },
  pending: { text: 'Bekliyor', cls: 'bg-ink/10 text-ink/60' },
  checking: { text: 'Denetleniyor', cls: 'bg-accent/20 text-ink' }
}
const KIND: Record<CheckResult['kind'], string> = { playlist: 'Liste', xtream: 'Xtream', stream: 'Yayın', unknown: '?' }

const fmtDate = (t: number) => new Date(t * 1000).toLocaleDateString('tr-TR')
const daysLeft = (t: number) => Math.ceil((t * 1000 - Date.now()) / 86_400_000)
const num = (n?: number) => (n == null ? '' : n.toLocaleString('tr-TR'))

export default function CheckerView() {
  const chk = useStore((s) => s.chk)
  const { chkSet, chkStart, chkCancel, chkClear, addProfileQuiet } = useStore.getState()
  const [comments, setComments] = useState(false)
  const [withPartial, setWithPartial] = useState(false)
  const [note, setNote] = useState('')

  const flash = (m: string) => { setNote(m); setTimeout(() => setNote(''), 3500) }
  const sorted = useMemo(() => sortResults(chk.results, chk.sort), [chk.results, chk.sort])
  const counts = useMemo(() => {
    const c = { all: chk.results.length, active: 0, partial: 0, dead: 0, done: 0 }
    for (const r of chk.results) {
      if (r.status === 'active') c.active++
      else if (r.status === 'partial') c.partial++
      else if (r.status === 'dead') c.dead++
      if (r.status !== 'pending' && r.status !== 'checking') c.done++
    }
    return c
  }, [chk.results])
  const shown = useMemo(
    () => (chk.filter === 'all' ? sorted : sorted.filter((r) => r.status === chk.filter)), [sorted, chk.filter])
  const pct = counts.all ? Math.round((counts.done / counts.all) * 100) : 0

  const openFile = async () => {
    try {
      const t = await window.api.openTextFile()
      if (t != null) chkSet({ text: chk.text ? `${chk.text.trimEnd()}\n${t}` : t })
    } catch (e) { toast(clean(e), 'error') }
  }
  const save = async (name: string, content: string) => {
    const p = await window.api.saveTextFile(name, content)
    if (p) flash(`Kaydedildi: ${p}`)
  }
  const exportText = () => activeLinksText(sorted, { partial: withPartial, comments })
  const addProfile = async (r: CheckResult) => {
    try {
      const x = parseXtreamUrl(r.url)
      if (x && x.kind !== 'stream') await addProfileQuiet({ name: r.label || r.host, type: 'xtream', server: x.base, username: x.user, password: x.pass })
      else await addProfileQuiet({ name: r.label || r.host, type: 'm3u', url: r.url })
      flash('Profil eklendi')
    } catch (e) { toast(clean(e), 'error') }
  }
  const copy = async (text: string, ok: string) => {
    try { await navigator.clipboard.writeText(text); flash(ok) } catch { toast(text) }
  }

  return (
    <div className="h-full flex flex-col">
      <div className="p-4 border-b border-line space-y-3">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-semibold flex-1">Link denetleyici</h1>
          <button className="btn" onClick={openFile} disabled={chk.running}>📄 TXT dosyası aç</button>
        </div>
        <textarea
          className="field font-mono text-xs h-28 resize-y" spellCheck={false} disabled={chk.running}
          placeholder={'Her satıra bir link yazın veya TXT dosyası açın. Önüne açıklama yazabilirsiniz:\nSağlayıcı A - http://sunucu:8080/get.php?username=u&password=p&type=m3u_plus\nhttp://sunucu/liste.m3u'}
          value={chk.text} onChange={(e) => chkSet({ text: e.target.value })} />

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <label className="flex items-center gap-2">Zaman aşımı
            <input className="field !w-16 !py-1" type="number" min={3} max={60} value={chk.opts.timeoutSec} disabled={chk.running}
              onChange={(e) => chkSet({ opts: { ...chk.opts, timeoutSec: Number(e.target.value) } })} /> sn
          </label>
          <label className="flex items-center gap-2">Eşzamanlı
            <input className="field !w-16 !py-1" type="number" min={1} max={20} value={chk.opts.concurrency} disabled={chk.running}
              onChange={(e) => chkSet({ opts: { ...chk.opts, concurrency: Number(e.target.value) } })} />
          </label>
          <label className="flex items-center gap-2" title="Listelerden 3 rastgele kanalı açmayı dener">
            <input type="checkbox" checked={chk.opts.deep} disabled={chk.running}
              onChange={(e) => chkSet({ opts: { ...chk.opts, deep: e.target.checked } })} /> Derin kontrol (örnek kanalları aç)
          </label>
          <label className="flex items-center gap-2" title="Tüm listeyi indirir; büyük listelerde uzun sürer">
            <input type="checkbox" checked={chk.opts.count} disabled={chk.running}
              onChange={(e) => chkSet({ opts: { ...chk.opts, count: e.target.checked } })} /> Kanal sayısını say
          </label>
          <div className="flex-1" />
          {chk.running
            ? <button className="btn !bg-red-600 hover:!bg-red-500 text-white" onClick={chkCancel}>⏹ Durdur</button>
            : <button className="btn-primary" onClick={chkStart}>▶ Denetle</button>}
        </div>

        {chk.results.length > 0 && (
          <div className="space-y-1">
            <div className="h-1.5 rounded bg-ink/10 overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${pct}%` }} /></div>
            <div className="text-xs text-ink/60">
              {counts.done} / {counts.all} denetlendi · {counts.active} aktif · {counts.partial} kısmen · {counts.dead} pasif
              {chk.running && ' · çalışıyor…'}
            </div>
          </div>
        )}
      </div>

      {chk.results.length > 0 && (
        <div className="px-4 py-2 border-b border-line flex flex-wrap items-center gap-2">
          {([['all', 'Tümü', counts.all], ['active', 'Aktif', counts.active], ['partial', 'Kısmen', counts.partial], ['dead', 'Pasif', counts.dead]] as const).map(([k, label, n]) => (
            <button key={k} onClick={() => chkSet({ filter: k })}
              className={`px-3 py-1 rounded-full text-xs ${chk.filter === k ? 'bg-accent text-white' : 'bg-ink/10 hover:bg-ink/20'}`}>{label} ({n})</button>
          ))}
          <div className="flex-1" />
          <label className="flex items-center gap-2 text-xs text-ink/60">Sırala
            <select className="field !w-auto !py-1" value={chk.sort} onChange={(e) => chkSet({ sort: e.target.value as SortKey })}>
              <option value="smart">Akıllı (örnek başarısı → hız)</option>
              <option value="speed">Yanıt süresi</option>
              <option value="channels">Kanal sayısı</option>
              <option value="expiry">Hesap bitiş tarihi</option>
              <option value="name">Ad</option>
            </select>
          </label>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {chk.results.length === 0 && (
          <div className="text-sm text-ink/45 max-w-xl space-y-2">
            <p>TXT dosyanızdaki IPTV linklerini tek tek deneyip hangilerinin çalıştığını bulur ve aktif olanları sıralar.</p>
            <p>Desteklenen linkler: M3U/M3U8 liste adresleri, Xtream Codes (get.php, player_api.php) ve doğrudan yayın adresleri.
              Xtream hesaplarında durum, bitiş tarihi ve bağlantı sayısı da okunur. Derin kontrol, listelerden rastgele 3 kanalı açarak listenin gerçekten çalıştığını doğrular.</p>
            <p>Aynı sunucuya en fazla 2 istek gönderilir. Yalnızca erişim hakkınız olan kaynakları denetleyin.</p>
          </div>
        )}
        {shown.map((r) => {
          const b = BADGE[r.status]
          return (
            <div key={r.id} className="p-3 rounded-lg bg-panel border border-line flex items-start gap-3">
              <span className={`mt-0.5 px-2 py-0.5 rounded text-xs font-medium whitespace-nowrap ${b.cls}`}>{b.text}</span>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-sm flex items-center gap-2">
                  <span className="truncate font-medium">{r.label || r.host}</span>
                  <span className="text-[10px] px-1.5 rounded bg-ink/10 text-ink/60">{KIND[r.kind]}</span>
                </div>
                <div className="text-xs text-ink/45 truncate font-mono" title={r.url}>{r.url}</div>
                <div className="text-xs text-ink/60 flex flex-wrap gap-x-4">
                  {r.ms != null && <span>⏱ {r.ms} ms</span>}
                  {r.channels != null && <span>📺 {num(r.live)} canlı · 🎬 {num(r.vod)} film · 🎞 {num(r.series)} dizi</span>}
                  {r.account && <span>👤 {r.account.status}{r.account.trial ? ' (deneme)' : ''}</span>}
                  {r.account && <span>📅 {r.account.expires ? `${fmtDate(r.account.expires)} (${daysLeft(r.account.expires)} gün)` : 'sınırsız'}</span>}
                  {r.account && <span>🔗 {r.account.activeConn ?? 0}/{r.account.maxConn ?? '?'} bağlantı</span>}
                  {r.deep && <span>✔ Örnek: {r.deep.ok}/{r.deep.total}</span>}
                </div>
                {r.reason && <div className={`text-xs ${r.status === 'dead' ? 'text-red-400' : 'text-amber-400'}`}>{r.reason}</div>}
              </div>
              <div className="flex gap-1 shrink-0">
                <button className="btn !px-2" title="Linki kopyala" onClick={() => copy(r.url, 'Link kopyalandı')}>⧉</button>
                {(r.status === 'active' || r.status === 'partial') && r.kind !== 'stream' && (
                  <button className="btn !px-2" title="Profil olarak ekle" onClick={() => addProfile(r)}>➕ Profil</button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {chk.results.length > 0 && (
        <div className="p-3 border-t border-line flex flex-wrap items-center gap-2 text-sm">
          <button className="btn-primary" disabled={counts.active + (withPartial ? counts.partial : 0) === 0}
            onClick={() => save('aktif-linkler.txt', exportText())}>💾 Aktifleri TXT kaydet</button>
          <button className="btn" disabled={counts.active === 0} onClick={() => copy(exportText(), 'Aktif linkler panoya kopyalandı')}>⧉ Panoya kopyala</button>
          <button className="btn" onClick={() => save('denetim-raporu.csv', toCsv(sorted))}>📊 Raporu CSV kaydet</button>
          <label className="flex items-center gap-1.5 text-xs text-ink/60"><input type="checkbox" checked={withPartial} onChange={(e) => setWithPartial(e.target.checked)} /> Kısmen çalışanlar dahil</label>
          <label className="flex items-center gap-1.5 text-xs text-ink/60"><input type="checkbox" checked={comments} onChange={(e) => setComments(e.target.checked)} /> Açıklama satırı ekle</label>
          <div className="flex-1" />
          {note && <span className="text-xs text-emerald-400 truncate max-w-[40%]">{note}</span>}
          <button className="btn" disabled={chk.running} onClick={chkClear}>Sonuçları temizle</button>
        </div>
      )}
    </div>
  )
}
