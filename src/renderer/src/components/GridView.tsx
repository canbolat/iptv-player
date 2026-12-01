import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { Item } from '../../../shared/types'
import { norm } from '../../../shared/m3u'
import { NO_GROUPS, useStore } from '../store'
import Icon from './Icon'
import { ErrorBox, Logo } from './ui'

const CARD_BASE = { small: 140, normal: 168, large: 208 }

export default function GridView({ kind }: { kind: 'vod' | 'series' }) {
  const allItems = useStore((s) => s.items[kind])
  const hidden = useStore((s) => (s.pinSet && !s.unlocked ? s.locks : NO_GROUPS))
  const loading = useStore((s) => s.loading[kind])
  const error = useStore((s) => s.error)
  const { loadKind, openDetail } = useStore.getState()

  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [cols, setCols] = useState(5)
  const dq = useDeferredValue(q)
  const f = useStore((s) => s.settings.uiScale) / 100
  const cardSize = useStore((s) => s.settings.cardSize)
  const CARD_W = Math.round(CARD_BASE[cardSize] * f)
  const posterH = Math.round((CARD_W - 8) * 1.5)
  const ROW_H = posterH + Math.round(58 * f)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setCols(Math.max(1, Math.floor((el.clientWidth - 16) / CARD_W))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [CARD_W])

  const items = useMemo(() => (hidden.length ? allItems.filter(((hs) => (i: { group: string }) => !hs.has(i.group))(new Set(hidden))) : allItems), [allItems, hidden])
  const cats = useMemo(() => [...new Set(items.map((i) => i.group))].sort((a, b) => a.localeCompare(b, 'tr')), [items])
  const list = useMemo(() => {
    const nq = norm(dq.trim())
    return items.filter((i) => (!cat || i.group === cat) && (!nq || norm(i.name).includes(nq)))
  }, [items, dq, cat])

  const rows = Math.ceil(list.length / cols)
  const v = useVirtualizer({ count: rows, getScrollElement: () => ref.current, estimateSize: () => ROW_H, overscan: 3 })
  useEffect(() => { v.measure() }, [ROW_H])

  if (loading && items.length === 0) {
    return (
      <div className="h-full overflow-hidden p-3 flex flex-wrap content-start gap-2">
        {Array.from({ length: 18 }, (_, i) => <div key={i} className="skeleton" style={{ width: CARD_W - 8, height: posterH + Math.round(46 * f) }} />)}
      </div>
    )
  }
  if (error && items.length === 0) return <ErrorBox message={error} onRetry={() => loadKind(kind, true)} />

  return (
    <div className="h-full flex flex-col">
      <div className="p-3 flex flex-wrap items-center gap-2 border-b border-line">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/40 pointer-events-none" />
          <input className="field !pl-9" placeholder={`Ara (${items.length.toLocaleString('tr-TR')} içerik)`} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="field max-w-xs" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Tüm kategoriler</option>
          {cats.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <span className="text-xs text-ink/45 ml-auto">{list.length.toLocaleString('tr-TR')} sonuç</span>
      </div>
      <div ref={ref} className="flex-1 overflow-y-auto px-2">
        {items.length === 0 && (
          <div className="p-10 text-center text-sm text-ink/45 max-w-md mx-auto space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-ink/5 flex items-center justify-center mx-auto text-ink/35"><Icon name={kind === 'vod' ? 'film' : 'layers'} size={26} /></div>
            <div>{kind === 'vod' ? 'Bu kaynakta film bulunamadı.' : 'Bu kaynakta dizi bulunamadı.'}</div>
            <div className="text-xs text-ink/35">M3U listelerinde film/dizi; adres yolundaki /movie/ ve /series/ ifadelerinden, video dosya uzantısından (.mp4, .mkv) ve "S01E02" gibi bölüm adlarından otomatik ayrılır.</div>
          </div>
        )}
        {items.length > 0 && list.length === 0 && <div className="p-10 text-center text-sm text-ink/45">Sonuç yok.</div>}
        <div style={{ height: v.getTotalSize(), position: 'relative' }}>
          {v.getVirtualItems().map((row) => (
            <div key={row.index} className="absolute inset-x-0 flex gap-2 py-1"
              style={{ height: row.size, transform: `translateY(${row.start}px)` }}>
              {list.slice(row.index * cols, row.index * cols + cols).map((it) => (
                <button key={it.id} onClick={() => openDetail(it)} title={it.name}
                  className="group relative text-left rounded-xl overflow-hidden bg-panel border border-line hover:border-accent/70 hover:-translate-y-0.5 hover:shadow-xl transition duration-150 flex flex-col"
                  style={{ width: CARD_W - 8, height: posterH + Math.round(46 * f) }}>
                  <div className="relative bg-ink/10 flex items-center justify-center overflow-hidden" style={{ height: posterH }}>
                    {it.logo ? <Poster src={it.logo} name={it.name} /> : <Logo name={it.name} size={80} />}
                    <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <span className="w-12 h-12 rounded-full bg-accent text-white flex items-center justify-center shadow-xl scale-90 group-hover:scale-100 transition-transform">
                        <Icon name="play" size={22} />
                      </span>
                    </span>
                    {it.rating && Number(it.rating) > 0 && (
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-black/65 text-amber-300 text-[11px] font-semibold flex items-center gap-1">
                        <Icon name="starFill" size={10} />{it.rating}
                      </span>
                    )}
                  </div>
                  <div className="px-2.5 py-2 min-w-0">
                    <div className="text-[13px] font-medium truncate text-ink/90">{it.name}</div>
                    <div className="text-[11px] text-ink/45 truncate">{it.group}</div>
                  </div>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function Poster({ src, name }: { src: string; name: string }) {
  const [bad, setBad] = useState(false)
  if (bad) return <Logo name={name} size={80} />
  return <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className="w-full h-full object-cover" />
}
