import type { Tab } from './store'
import type { IconName } from './components/Icon'

export interface NavItem { tab: Tab; label: string; icon: IconName }

export const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  { title: 'İzle', items: [
    { tab: 'live', label: 'Canlı TV', icon: 'tv' },
    { tab: 'epg', label: 'Rehber', icon: 'calendar' },
    { tab: 'vod', label: 'Filmler', icon: 'film' },
    { tab: 'series', label: 'Diziler', icon: 'layers' },
    { tab: 'continue', label: 'Devam Et', icon: 'history' }
  ] },
  { title: 'Kütüphane', items: [
    { tab: 'recordings', label: 'Kayıtlar', icon: 'record' },
    { tab: 'downloads', label: 'İndirilenler', icon: 'download' }
  ] },
  { title: 'Araçlar', items: [
    { tab: 'checker', label: 'Denetleyici', icon: 'shieldCheck' },
    { tab: 'diagnostics', label: 'Tanılama', icon: 'activity' }
  ] }
]

export const SETTINGS_NAV: NavItem = { tab: 'settings', label: 'Ayarlar', icon: 'sliders' }
export const ALL_NAV: NavItem[] = [...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_NAV]
