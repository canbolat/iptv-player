import Icon from './Icon'
import { TOP_H } from '../layout'

export function LogoMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6.5" fill="rgb(var(--accent))" />
      <path d="M9.2 7.2l7.6 4.8-7.6 4.8z" fill="#fff" />
    </svg>
  )
}

/** Sürüklenebilir üst çubuk: pencere denetim düğmeleri sağda (titleBarOverlay) çizilir. */
export default function TopBar({ mini, dark, onSearch, onToggleTheme }: {
  mini: boolean
  dark: boolean
  onSearch(): void
  onToggleTheme(): void
}) {
  const mac = /Mac/i.test(navigator.platform)
  return (
    <div className="drag shrink-0 flex items-center gap-3 bg-panel border-b border-line select-none"
      style={{ height: TOP_H, paddingLeft: mac ? 80 : 12, paddingRight: mac ? 12 : 150 }}>
      <div className="flex items-center gap-2 text-[13px] font-semibold tracking-tight text-ink/90">
        <LogoMark />{!mini && <span>IPTV Player</span>}
      </div>
      {!mini ? (
        <div className="flex-1 flex justify-center min-w-0">
          <button onClick={onSearch}
            className="no-drag w-[380px] max-w-full h-7 rounded-lg bg-ink/5 hover:bg-ink/10 text-ink/50 text-xs flex items-center gap-2 px-3 transition-colors">
            <Icon name="search" size={14} />
            <span className="truncate">Kanal, film veya komut ara…</span>
            <kbd className="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-ink/10 text-ink/50 font-sans">Ctrl K</kbd>
          </button>
        </div>
      ) : <div className="flex-1" />}
      <button className="no-drag w-7 h-7 rounded-lg hover:bg-ink/10 text-ink/60 hover:text-ink flex items-center justify-center transition-colors"
        title="Temayı değiştir" onClick={onToggleTheme}>
        <Icon name={dark ? 'sun' : 'moon'} size={16} />
      </button>
    </div>
  )
}
