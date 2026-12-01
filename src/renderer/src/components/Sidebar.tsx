import { shallow } from 'zustand/shallow'
import type { Profile } from '../../../shared/types'
import { useStore } from '../store'
import type { NavItem } from '../nav'
import { NAV_GROUPS, SETTINGS_NAV } from '../nav'
import Icon from './Icon'

const TYPE_LABEL: Record<Profile['type'], string> = { m3u: 'M3U listesi', xtream: 'Xtream Codes', stalker: 'Stalker portal' }

export default function Sidebar({ width, onAddProfile, onEditProfile, onUnlock }: {
  width: number
  onAddProfile(): void
  onEditProfile(p: Profile): void
  onUnlock(): void
}) {
  const st = useStore((x) => ({
    collapsed: x.settings.sidebarCollapsed, profiles: x.profiles, activeId: x.activeId, tab: x.tab, mini: x.mini,
    pinSet: x.pinSet, hasLocks: x.locks.length > 0, unlocked: x.unlocked,
    activeRec: x.recordings.filter((r) => r.type === 'record' && r.status === 'recording').length,
    activeDl: x.recordings.filter((r) => r.type === 'download' && (r.status === 'recording' || r.status === 'queued')).length
  }), shallow)
  const { setTab, selectProfile, saveSettings, lock } = useStore.getState()
  const { collapsed } = st
  const profile = st.profiles.find((p) => p.id === st.activeId)
  const badge = (tab: string) => (tab === 'recordings' ? st.activeRec : tab === 'downloads' ? st.activeDl : 0)

  const item = (n: NavItem) => {
    const active = st.tab === n.tab
    const b = badge(n.tab)
    return (
      <button key={n.tab} onClick={() => setTab(n.tab)} title={collapsed ? n.label : undefined}
        className={`group relative w-full flex items-center gap-3 rounded-lg text-sm transition-colors ${collapsed ? 'justify-center h-10' : 'px-3 h-9'} ${active ? 'bg-accent/15 text-ink font-medium' : 'text-ink/65 hover:bg-ink/5 hover:text-ink'}`}>
        <Icon name={n.icon} size={18} className={active ? 'text-accent' : 'text-ink/50 group-hover:text-ink/80'} />
        {!collapsed && <span className="flex-1 text-left truncate">{n.label}</span>}
        {b > 0 && (
          collapsed
            ? <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            : <span className="min-w-5 h-5 px-1.5 rounded-full bg-red-500/90 text-white text-[11px] font-semibold flex items-center justify-center">{b}</span>
        )}
      </button>
    )
  }

  return (
    <aside className={`${st.mini ? 'hidden' : 'flex'} flex-col bg-panel border-r border-line transition-[width] duration-200`} style={{ width }}>
      <div className="p-3">
        {collapsed ? (
          <button onClick={() => saveSettings({ sidebarCollapsed: false })} title={profile?.name ?? 'Profil yok'}
            className="mx-auto flex w-10 h-10 rounded-xl bg-accent/20 text-accent text-sm font-semibold items-center justify-center">
            {profile ? profile.name.trim().charAt(0).toUpperCase() || '?' : <Icon name="user" size={18} />}
          </button>
        ) : (
          <>
            <div className="relative flex items-center gap-3 p-2.5 rounded-xl bg-ink/5 hover:bg-ink/10 transition-colors">
              <div className="w-9 h-9 rounded-lg bg-accent/20 text-accent font-semibold flex items-center justify-center shrink-0">
                {profile ? profile.name.trim().charAt(0).toUpperCase() || '?' : <Icon name="user" size={18} />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-ink">{profile?.name ?? 'Profil yok'}</div>
                <div className="text-[11px] text-ink/45">{profile ? TYPE_LABEL[profile.type] : 'Bir profil ekleyin'}</div>
              </div>
              <Icon name="chevronsUpDown" size={16} className="text-ink/40" />
              <select className="absolute inset-0 opacity-0 cursor-pointer" value={st.activeId ?? ''} aria-label="Profil seç"
                disabled={st.profiles.length === 0} onChange={(e) => selectProfile(e.target.value)}>
                {st.profiles.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </div>
            <div className="flex gap-2 mt-2">
              <button className="btn flex-1 !py-1 text-xs flex items-center justify-center gap-1.5" onClick={onAddProfile}>
                <Icon name="plus" size={14} />Profil ekle
              </button>
              {profile && (
                <button className="btn !px-2.5 !py-1" title="Profili düzenle" onClick={() => onEditProfile(profile)}>
                  <Icon name="pencil" size={14} />
                </button>
              )}
            </div>
          </>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-2 space-y-4">
        {NAV_GROUPS.map((g) => (
          <div key={g.title} className="space-y-0.5">
            {!collapsed && <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-ink/35">{g.title}</div>}
            {collapsed && <div className="mx-3 border-t border-line first:hidden" />}
            {g.items.map(item)}
          </div>
        ))}
      </nav>

      <div className="px-2 pb-2 space-y-1">
        {st.pinSet && st.hasLocks && (
          st.unlocked
            ? <button className={`w-full flex items-center gap-3 rounded-lg text-sm text-ink/65 hover:bg-ink/5 ${collapsed ? 'justify-center h-10' : 'px-3 h-9'}`} title="Tekrar kilitle" onClick={() => lock()}>
                <Icon name="unlock" size={18} className="text-emerald-500" />{!collapsed && 'Tekrar kilitle'}
              </button>
            : <button className={`w-full flex items-center gap-3 rounded-lg text-sm text-ink/65 hover:bg-ink/5 ${collapsed ? 'justify-center h-10' : 'px-3 h-9'}`} title="Kilitli içeriği aç" onClick={onUnlock}>
                <Icon name="lock" size={18} className="text-amber-500" />{!collapsed && 'Kilitli içeriği aç'}
              </button>
        )}
        {item(SETTINGS_NAV)}
        <button className={`w-full flex items-center gap-3 rounded-lg text-xs text-ink/40 hover:bg-ink/5 hover:text-ink/70 ${collapsed ? 'justify-center h-9' : 'px-3 h-8'}`}
          title={collapsed ? 'Kenar çubuğunu genişlet' : 'Kenar çubuğunu daralt'}
          onClick={() => saveSettings({ sidebarCollapsed: !collapsed })}>
          <Icon name={collapsed ? 'chevronsRight' : 'chevronsLeft'} size={16} />{!collapsed && 'Daralt'}
        </button>
      </div>
    </aside>
  )
}
