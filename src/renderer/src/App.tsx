import { useEffect, useRef, useState } from 'react'
import { shallow } from 'zustand/shallow'
import type { Profile } from '../../shared/types'
import { Tab, useStore } from './store'
import { applyLanguage } from './i18nDom'
import { applyScale, applyTheme } from './theme'
import CatchupDialog from './components/CatchupDialog'
import CheckerView from './components/CheckerView'
import ContinueView from './components/ContinueView'
import DiagnosticsView from './components/DiagnosticsView'
import EpgGrid from './components/EpgGrid'
import EpgInfo from './components/EpgInfo'
import GridView from './components/GridView'
import LiveView from './components/LiveView'
import PinDialog from './components/PinDialog'
import Player from './components/Player'
import ProfileDialog from './components/ProfileDialog'
import RecordDialog from './components/RecordDialog'
import RecordingsView from './components/RecordingsView'
import SettingsView from './components/SettingsView'
import CommandPalette from './components/CommandPalette'
import DetailModal from './components/DetailModal'
import Icon from './components/Icon'
import Sidebar from './components/Sidebar'
import Toasts from './components/Toasts'
import TopBar from './components/TopBar'
import { TOP_H } from './layout'
import { toast } from './toast'

const SIDEBAR_W = 232
const SIDEBAR_COLLAPSED_W = 68
const LIST_W = 380

export default function App() {
  // Yalnızca arayüzü ilgilendiren alanlara abone ol: kayıt ilerlemesi, tanılama gibi sık değişen
  // veriler tüm uygulamayı (ve oynatıcıyı) gereksiz yere yeniden çizmesin.
  const st = useStore((x) => ({
    ready: x.ready, profiles: x.profiles, activeId: x.activeId, settings: x.settings, tab: x.tab, mini: x.mini,
    playing: x.playing, playError: x.playError, recDialog: x.recDialog, detailItem: x.detailItem,
    isRec: x.playing ? x.isRecording(x.playing.url) : false,
    // Kayıt sürerken aynı kanalı kayıt dosyasından izle (sağlayıcıya tek bağlantı)
    effUrl: x.playing
      ? (x.isRecording(x.playing.url) && x.recTail[x.playing.url] && !x.tailFailed[x.playing.url] ? x.recTail[x.playing.url] : x.playing.url)
      : undefined
  }), shallow)
  const s = { ...useStore.getState(), ...st }
  const [dialog, setDialog] = useState<{ profile?: Profile } | null>(null)
  const [catchup, setCatchup] = useState(false)
  const [pinDlg, setPinDlg] = useState(false)
  const [palette, setPalette] = useState(false)
  const tailRetries = useRef(0)
  useEffect(() => { tailRetries.current = 0 }, [st.effUrl])

  useEffect(() => { s.init() }, [])
  useEffect(() => { if (s.ready) applyLanguage(s.settings.language) }, [s.ready, s.settings.language])
  useEffect(() => { if (s.ready) applyScale(s.settings.uiScale) }, [s.ready, s.settings.uiScale])
  useEffect(() => {
    if (!s.ready) return
    const { theme, accent } = s.settings
    applyTheme(theme, accent)
    if (theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const on = () => applyTheme(theme, accent)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [s.ready, s.settings.theme, s.settings.accent])
  useEffect(() => {
    s.refreshRecordings()
    s.refreshSchedules()
    const id = setInterval(() => { s.refreshRecordings(); s.refreshSchedules() }, 2000)
    return () => clearInterval(id)
  }, [])
  // Ctrl+K: hızlı arama / komut paleti
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((v) => !v) }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  const profile = s.profiles.find((p) => p.id === s.activeId)
  const f = (s.settings.uiScale || 100) / 100
  const collapsed = s.settings.sidebarCollapsed
  const sidebarW = collapsed ? SIDEBAR_COLLAPSED_W : Math.round(SIDEBAR_W * f)
  const listW = Math.round(LIST_W * f)
  const p = s.playing
  const live = p?.target.kind === 'live'
  const showPlayer = !!p && (s.mini || p.overlay || (live && s.tab === 'live'))
  const fullscreenLayout = s.mini || !!p?.overlay
  const dark = document.documentElement.dataset.theme !== 'light'

  const external = async () => {
    if (!p) return
    if (p.url.startsWith('iptvfile:')) {
      const id = p.url.replace(/^iptvfile:\/\/rec\//, '').replace(/\.[a-z0-9]+$/i, '')
      const r = await window.api.openRecording(id)
      if (!r.ok) toast(r.error ?? 'Açılamadı', 'error')
      return
    }
    const r = await window.api.openExternal(p.url)
    if (!r.ok) toast(r.error ?? 'Açılamadı', 'error')
  }

  if (!s.ready) return null

  return (
    <div className="h-full flex flex-col">
      <TopBar mini={s.mini} dark={dark} onSearch={() => setPalette(true)}
        onToggleTheme={() => s.saveSettings({ theme: dark ? 'light' : 'dark' })} />

      <div className="flex-1 min-h-0 flex">
        <Sidebar width={sidebarW} onAddProfile={() => setDialog({})} onEditProfile={(pr) => setDialog({ profile: pr })} onUnlock={() => setPinDlg(true)} />

        {/* İçerik */}
        <main className="flex-1 min-w-0 relative">
          <div key={s.tab} className="h-full page-in">
            {s.profiles.length === 0 && s.tab !== 'checker' && s.tab !== 'settings' ? (
              <div className="h-full flex flex-col items-center justify-center gap-5 text-center p-8">
                <div className="w-20 h-20 rounded-3xl bg-accent/15 text-accent flex items-center justify-center">
                  <Icon name="satellite" size={38} />
                </div>
                <div className="space-y-1.5">
                  <div className="text-xl font-semibold text-ink">Başlamak için bir profil ekleyin</div>
                  <div className="text-sm text-ink/50 max-w-md">M3U/M3U8 bağlantısı, yerel playlist dosyası, Xtream Codes hesabı veya Stalker portalı ekleyebilirsiniz. Uygulama hazır içerik sağlamaz.</div>
                </div>
                <div className="flex gap-2">
                  <button className="btn-primary flex items-center gap-2" onClick={() => setDialog({})}><Icon name="plus" size={16} />Profil ekle</button>
                  <button className="btn flex items-center gap-2" onClick={() => s.setTab('checker')}><Icon name="shieldCheck" size={16} />Linkleri denetle</button>
                </div>
              </div>
            ) : (
              <>
                {s.tab === 'live' && (
                  <div className="h-full flex">
                    <div className="border-r border-line" style={{ width: listW }}><LiveView /></div>
                    <div className="flex-1 flex flex-col items-center justify-center gap-3 text-ink/35">
                      {s.playError
                        ? <span className="text-red-400 text-sm max-w-sm text-center">{s.playError}</span>
                        : <>
                            <div className="w-16 h-16 rounded-2xl bg-ink/5 flex items-center justify-center"><Icon name="tv" size={30} /></div>
                            <div className="text-sm">Soldan bir kanal seçin</div>
                            <div className="text-xs text-ink/30">Ctrl K ile hızlıca arayın</div>
                          </>}
                    </div>
                  </div>
                )}
                {s.tab === 'epg' && <EpgGrid />}
                {s.tab === 'vod' && <GridView kind="vod" />}
                {s.tab === 'series' && <GridView kind="series" />}
                {s.tab === 'continue' && <ContinueView />}
                {s.tab === 'recordings' && <RecordingsView type="record" />}
                {s.tab === 'downloads' && <RecordingsView type="download" />}
                {s.tab === 'diagnostics' && <DiagnosticsView />}
                {s.tab === 'checker' && <CheckerView />}
                {s.tab === 'settings' && <SettingsView onEdit={(pr) => setDialog({ profile: pr })} />}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Oynatıcı: tek noktada, sabit konumlu (üst çubuğun altında); yerleşim moda göre değişir */}
      {showPlayer && p && (
        <div className="fixed z-30 bg-black"
          style={fullscreenLayout ? { top: TOP_H, left: 0, right: 0, bottom: 0 } : { top: TOP_H, right: 0, bottom: 0, left: sidebarW + listW }}>
          <Player
            url={st.effUrl ?? p.url}
            title={p.target.title}
            live={!!live}
            startAt={p.startAt}
            mini={s.mini}
            header={live ? <EpgInfo tvgId={p.target.tvgId} /> : undefined}
            onClose={() => s.stop()}
            onStep={(d) => s.step(d)}
            onToggleMini={() => s.setMini(!s.mini)}
            onExternal={external}
            onProgress={(pos, dur) => s.saveProgress(pos, dur)}
            engine={s.settings.engine}
            bufferSec={s.settings.bufferSec}
            prebufferSec={s.settings.prebufferSec}
            pipeline={s.settings.pipeline}
            ffmpegVideo={s.settings.ffmpegVideo}
            recording={st.isRec}
            overlay={p.overlay}
            onRecord={live ? () => (s.isRecording(p.url) ? s.stopRecord() : s.setRecDialog(p.target)) : undefined}
            onCatchup={live && p.target.archive ? () => setCatchup(true) : undefined}
            onDiag={(e) => {
              s.recordDiag(p.target.title, e)
              // Kayıt dosyasından izleme çalışmazsa (2 yeniden deneme) özgün adrese dön
              if (e.type === 'retry' && st.effUrl && st.effUrl !== p.url && ++tailRetries.current >= 2) s.markTailFailed(p.url)
            }}
          />
        </div>
      )}

      {s.recDialog && (
        <RecordDialog
          title={s.recDialog.title}
          onClose={() => s.setRecDialog(undefined)}
          onStart={(m) => { const t = s.recDialog!; s.setRecDialog(undefined); s.startRecord(m, t) }}
          onSchedule={(at, m) => { const t = s.recDialog!; s.setRecDialog(undefined); s.schedule(t, at, m) }}
        />
      )}
      {s.detailItem && <DetailModal item={s.detailItem} onClose={() => s.openDetail(undefined)} />}
      {catchup && p && <CatchupDialog target={p.target} onClose={() => setCatchup(false)} />}
      {pinDlg && <PinDialog title="Kilitli içeriği aç" onSubmit={(pin) => s.unlock(pin)} onClose={() => setPinDlg(false)} />}
      {dialog && <ProfileDialog profile={dialog.profile} onClose={() => setDialog(null)} />}
      {palette && <CommandPalette onClose={() => setPalette(false)} onAddProfile={() => setDialog({})} />}
      <Toasts />
    </div>
  )
}
