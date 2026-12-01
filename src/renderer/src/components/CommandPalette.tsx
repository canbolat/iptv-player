import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { norm } from '../../../shared/m3u'
import type { Item } from '../../../shared/types'
import { useStore } from '../store'
import { ALL_NAV } from '../nav'
import { liveTarget } from '../target'
import Icon from './Icon'
import type { IconName } from './Icon'
import { Logo } from './ui'

interface Entry {
  key: string
  section: 'Komutlar' | 'Kanallar' | 'Filmler' | 'Diziler'
  title: string
  sub?: string
  icon?: IconName
  item?: Item
  run(): void
}

// Büyük listelerde her tuş vuruşunda yeniden normalleştirmemek için önbellek
const normCache = new WeakMap<Item[], string[]>()
const names = (items: Item[]) => {
  let n = normCache.get(items)
  if (!n) { n = items.map((i) => norm(i.name)); normCache.set(items, n) }
  return n
}

function find(items: Item[], nq: string, hidden: Set<string>, limit: number): Item[] {
  const n = names(items)
  const out: Item[] = []
  for (let i = 0; i < items.length && out.length < limit; i++) {
    if (n[i].includes(nq) && !hidden.has(items[i].group)) out.push(items[i])
  }
  return out
}

export default function CommandPalette({ onClose, onAddProfile }: { onClose(): void; onAddProfile(): void }) {
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const dq = useDeferredValue(q)
  const rows = useRef<(HTMLButtonElement | null)[]>([])

  const entries = useMemo<Entry[]>(() => {
    const s = useStore.getState()
    const hidden = new Set(s.pinSet && !s.unlocked ? s.locks : [])
    const go = (fn: () => void) => () => { onClose(); fn() }
    const actions: Entry[] = [
      ...ALL_NAV.map((n): Entry => ({ key: `nav-${n.tab}`, section: 'Komutlar', title: n.label, sub: 'Sayfaya git', icon: n.icon, run: go(() => s.setTab(n.tab)) })),
      ...([['dark', 'Koyu', 'moon'], ['amoled', 'AMOLED siyah', 'moon'], ['light', 'Açık', 'sun'], ['system', 'Sistemi izle', 'monitor']] as const)
        .map(([t, label, icon]): Entry => ({ key: `theme-${t}`, section: 'Komutlar', title: `Tema: ${label}`, icon, run: go(() => { s.saveSettings({ theme: t }) }) })),
      { key: 'sidebar', section: 'Komutlar', title: s.settings.sidebarCollapsed ? 'Kenar çubuğunu genişlet' : 'Kenar çubuğunu daralt', icon: 'chevronsLeft',
        run: go(() => { s.saveSettings({ sidebarCollapsed: !s.settings.sidebarCollapsed }) }) },
      { key: 'add-profile', section: 'Komutlar', title: 'Profil ekle', icon: 'plus', run: go(onAddProfile) }
    ]
    const nq = norm(dq.trim())
    if (!nq) return actions
    const out: Entry[] = actions.filter((a) => norm(a.title).includes(nq)).slice(0, 5)
    for (const it of find(s.items.live, nq, hidden, 25)) {
      out.push({ key: `l-${it.id}`, section: 'Kanallar', title: it.name, sub: it.group, item: it,
        run: go(() => { s.setTab('live'); s.play(liveTarget(it), { itemId: it.id, overlay: false }) }) })
    }
    for (const kind of ['vod', 'series'] as const) {
      for (const it of find(s.items[kind], nq, hidden, 8)) {
        out.push({ key: `${kind}-${it.id}`, section: kind === 'vod' ? 'Filmler' : 'Diziler', title: it.name, sub: it.group, item: it,
          run: go(() => { s.setTab(kind); s.openDetail(it) }) })
      }
    }
    return out
  }, [dq, onClose, onAddProfile])

  useEffect(() => { setIdx(0) }, [dq])
  useEffect(() => { rows.current[idx]?.scrollIntoView({ block: 'nearest' }) }, [idx])

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => (entries.length ? (i + 1) % entries.length : 0)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => (entries.length ? (i - 1 + entries.length) % entries.length : 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); entries[idx]?.run() }
    else if (e.key === 'Escape') { e.preventDefault(); onClose() }
  }

  let last = ''
  return (
    <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex justify-center pt-[12vh] px-4" onMouseDown={onClose}>
      <div className="modal-in w-[640px] max-w-full max-h-[68vh] flex flex-col bg-panel border border-line rounded-2xl shadow-2xl overflow-hidden self-start"
        onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-4 h-14 border-b border-line">
          <Icon name="search" size={18} className="text-ink/45" />
          <input autoFocus className="flex-1 bg-transparent outline-none text-[15px] placeholder:text-ink/35" value={q}
            placeholder="Kanal, film, dizi veya komut ara…" onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} />
          <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-ink/10 text-ink/50">Esc</kbd>
        </div>
        <div className="overflow-y-auto p-2">
          {entries.length === 0 && <div className="py-10 text-center text-sm text-ink/45">Sonuç bulunamadı.</div>}
          {entries.map((e, i) => {
            const head = e.section !== last
            last = e.section
            return (
              <div key={e.key}>
                {head && <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-ink/35">{e.section}</div>}
                <button ref={(el) => { rows.current[i] = el }} onMouseEnter={() => setIdx(i)} onClick={e.run}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left ${i === idx ? 'bg-accent/15' : ''}`}>
                  {e.item
                    ? <Logo src={e.item.logo} name={e.item.name} size={30} />
                    : <span className="w-[30px] h-[30px] rounded-lg bg-ink/8 flex items-center justify-center text-ink/60">{e.icon && <Icon name={e.icon} size={16} />}</span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink/90">{e.title}</span>
                    {e.sub && <span className="block truncate text-xs text-ink/45">{e.sub}</span>}
                  </span>
                  {i === idx && <Icon name="chevronRight" size={14} className="text-ink/40" />}
                </button>
              </div>
            )
          })}
        </div>
        <div className="flex items-center gap-4 px-4 h-9 border-t border-line text-[11px] text-ink/40">
          <span><kbd className="px-1 rounded bg-ink/10">↑↓</kbd> seç</span>
          <span><kbd className="px-1 rounded bg-ink/10">Enter</kbd> aç</span>
          <span className="ml-auto">Ctrl K ile aç/kapat</span>
        </div>
      </div>
    </div>
  )
}
