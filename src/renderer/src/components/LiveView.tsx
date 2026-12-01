import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { norm } from '../../../shared/m3u'
import type { EpgEntry } from '../../../shared/types'
import { NO_GROUPS, useStore } from '../store'
import { liveTarget } from '../target'
import Icon from './Icon'
import { ErrorBox, Logo } from './ui'

const ALL = '__all__'
const FAV = '__fav__'

export default function LiveView() {
  const allItems = useStore((s) => s.items.live)
  const hidden = useStore((s) => (s.pinSet && !s.unlocked ? s.locks : NO_GROUPS))
  const loading = useStore((s) => s.loading.live)
  const error = useStore((s) => s.error)
  const favs = useStore((s) => s.favs)
  const playing = useStore((s) => s.playing)
  const notice = useStore((s) => s.notice)
  const compact = useStore((s) => s.settings.density === 'compact')
  const f = useStore((s) => s.settings.uiScale) / 100
  const rowH = Math.round((compact ? 46 : 58) * f)
  const { play, toggleFav, loadKind, setVisibleLive, setRecDialog } = useStore.getState()

  const [q, setQ] = useState('')
  const [cat, setCat] = useState(ALL)
  const dq = useDeferredValue(q)
  const parentRef = useRef<HTMLDivElement>(null)

  const items = useMemo(() => (hidden.length ? allItems.filter(((hs) => (i: { group: string }) => !hs.has(i.group))(new Set(hidden))) : allItems), [allItems, hidden])
  const index = useMemo(() => items.map((it) => ({ it, n: norm(it.name) })), [items])
  const cats = useMemo(() => {
    const m = new Map<string, number>()
    for (const it of items) m.set(it.group, (m.get(it.group) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'tr'))
  }, [items])
  const favSet = useMemo(() => new Set(favs), [favs])

  const list = useMemo(() => {
    const nq = norm(dq.trim())
    return index
      .filter(({ it, n }) =>
        (cat === ALL || (cat === FAV ? favSet.has(it.id) : it.group === cat)) && (!nq || n.includes(nq)))
      .map((x) => x.it)
  }, [index, dq, cat, favSet])

  useEffect(() => { setVisibleLive(list) }, [list])

  const v = useVirtualizer({ count: list.length, getScrollElement: () => parentRef.current, estimateSize: () => rowH, overscan: 12 })
  useEffect(() => { v.measure() }, [rowH])

  // Görünen satırlar için "şimdi yayında" bilgisi
  const [nowMap, setNowMap] = useState<Record<string, EpgEntry>>({})
  const idsKey = v.getVirtualItems().map((r) => list[r.index]?.tvgId ?? '').join('|')
  useEffect(() => {
    const ids = [...new Set(idsKey.split('|').filter(Boolean))]
    if (ids.length === 0) return
    let alive = true
    const load = () => {
      const t = Date.now()
      window.api.epgRange(ids, t, t + 1).then((r) => {
        if (!alive) return
        setNowMap((m) => {
          const n = { ...m }
          for (const id of ids) {
            const e = r[id]?.find((x) => x.start <= t && t < x.stop)
            if (e) n[id] = e; else delete n[id]
          }
          return n
        })
      }).catch(() => {})
    }
    const to = setTimeout(load, 200)
    const iv = setInterval(load, 30_000)
    return () => { alive = false; clearTimeout(to); clearInterval(iv) }
  }, [idsKey])

  if (loading && items.length === 0) {
    return (
      <div className="h-full p-3 space-y-2 overflow-hidden">
        <div className="skeleton h-9" /><div className="skeleton h-9" />
        {Array.from({ length: 11 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-1">
            <div className="skeleton shrink-0" style={{ width: 38, height: 38 }} />
            <div className="flex-1 space-y-1.5"><div className="skeleton h-3 w-2/3" /><div className="skeleton h-2.5 w-1/3" /></div>
          </div>
        ))}
      </div>
    )
  }
  if (error && items.length === 0) return <ErrorBox message={error} onRetry={() => loadKind('live', true)} />

  return (
    <div className="h-full flex flex-col">
      <div className="p-3 space-y-2.5 border-b border-line">
        <div className="relative">
          <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/40 pointer-events-none" />
          <input className="field !pl-9 !pr-9" placeholder={`Kanal ara (${items.length.toLocaleString('tr-TR')} kanal)`} value={q}
            onChange={(e) => setQ(e.target.value)} />
          {q && (
            <button className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md hover:bg-ink/10 flex items-center justify-center text-ink/50" onClick={() => setQ('')}>
              <Icon name="x" size={14} />
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <div className="flex p-0.5 rounded-lg bg-ink/8 shrink-0">
            <button onClick={() => setCat(ALL)}
              className={`px-3 h-7 rounded-md text-xs font-medium transition-colors ${cat !== FAV ? 'bg-panel text-ink shadow' : 'text-ink/55 hover:text-ink'}`}>Tümü</button>
            <button onClick={() => setCat(FAV)}
              className={`px-3 h-7 rounded-md text-xs font-medium flex items-center gap-1 transition-colors ${cat === FAV ? 'bg-panel text-ink shadow' : 'text-ink/55 hover:text-ink'}`}>
              <Icon name={cat === FAV ? 'starFill' : 'star'} size={12} className="text-amber-400" />Favoriler ({favs.length})
            </button>
          </div>
          <select className="field !py-1 text-xs min-w-0" value={cat === ALL || cat === FAV ? '' : cat} onChange={(e) => setCat(e.target.value || ALL)}>
            <option value="">Tüm kategoriler ({items.length})</option>
            {cats.map(([c, n]) => <option key={c} value={c}>{c} ({n})</option>)}
          </select>
        </div>
        {notice && <div className="text-xs text-amber-400">{notice}</div>}
      </div>
      <div ref={parentRef} className="flex-1 overflow-y-auto">
        {list.length === 0 && (
          <div className="p-10 text-center text-sm text-ink/45 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-ink/5 flex items-center justify-center mx-auto text-ink/35"><Icon name={cat === FAV ? 'star' : 'search'} size={22} /></div>
            <div>{cat === FAV ? 'Henüz favori kanal yok.' : 'Sonuç yok.'}</div>
          </div>
        )}
        <div style={{ height: v.getTotalSize(), position: 'relative' }}>
          {v.getVirtualItems().map((row) => {
            const it = list[row.index]
            const active = playing?.itemId === it.id
            const fav = favSet.has(it.id)
            return (
              <div key={it.id} className="absolute inset-x-0 px-2" style={{ height: row.size, transform: `translateY(${row.start}px)` }}>
                <div className={`group h-[calc(100%-4px)] mt-0.5 flex items-center gap-3 px-2.5 rounded-xl cursor-pointer transition-colors ${active ? 'bg-accent/15 shadow-[inset_3px_0_0_rgb(var(--accent))]' : 'hover:bg-ink/5'}`}
                  onClick={() => play(liveTarget(it), { itemId: it.id, overlay: false })}>
                  <Logo src={it.logo} name={it.name} size={Math.round((compact ? 30 : 38) * f)} />
                  <div className="min-w-0 flex-1">
                    <div className={`truncate text-sm ${active ? 'font-semibold text-ink' : 'text-ink/90'}`}>{it.name}</div>
                    {nowMap[it.tvgId ?? ''] ? (
                      <>
                        <div className="truncate text-xs text-ink/55" title={nowMap[it.tvgId!].title}>{nowMap[it.tvgId!].title}</div>
                        <div className="mt-0.5 h-0.5 rounded bg-ink/15 overflow-hidden">
                          <div className="h-full bg-accent" style={{ width: `${Math.min(100, Math.max(0, ((Date.now() - nowMap[it.tvgId!].start) / (nowMap[it.tvgId!].stop - nowMap[it.tvgId!].start)) * 100))}%` }} />
                        </div>
                      </>
                    ) : <div className="truncate text-xs text-ink/40">{it.group}</div>}
                  </div>
                  <button className="w-7 h-7 rounded-lg flex items-center justify-center text-ink/45 hover:text-ink hover:bg-ink/10 opacity-0 group-hover:opacity-100 transition"
                    title="Zamanlı kayıt" onClick={(e) => { e.stopPropagation(); setRecDialog(liveTarget(it)) }}>
                    <Icon name="clock" size={15} />
                  </button>
                  <button className={`w-7 h-7 rounded-lg flex items-center justify-center hover:bg-ink/10 transition ${fav ? 'text-amber-400' : 'text-ink/40 hover:text-ink opacity-0 group-hover:opacity-100'}`}
                    title={fav ? 'Favoriden çıkar' : 'Favorilere ekle'} onClick={(e) => { e.stopPropagation(); toggleFav(it.id) }}>
                    <Icon name={fav ? 'starFill' : 'star'} size={16} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
