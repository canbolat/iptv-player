import { useState } from 'react'
import Icon from './Icon'

export function Logo({ src, name, size = 40, round = false }: { src?: string; name: string; size?: number; round?: boolean }) {
  const [bad, setBad] = useState(false)
  const initials = name.replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '▶'
  const cls = `shrink-0 ${round ? 'rounded-full' : 'rounded-md'}`
  if (!src || bad) {
    return (
      <div className={`${cls} flex items-center justify-center bg-gradient-to-br from-accent/40 to-ink/20 text-xs font-semibold text-ink/90`}
        style={{ width: size, height: size }}>
        {initials}
      </div>
    )
  }
  return (
    <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)}
      className={`${cls} object-contain bg-ink/10`} style={{ width: size, height: size }} />
  )
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-3 text-ink/60">
      <div className="w-10 h-10 rounded-full border-4 border-ink/10 border-t-accent animate-spin" />
      {label && <div className="text-sm">{label}</div>}
    </div>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-4 p-8 text-center">
      <div className="w-14 h-14 rounded-2xl bg-red-500/15 text-red-400 flex items-center justify-center"><Icon name="alert" size={26} /></div>
      <div className="text-ink/90 font-medium">Bir sorun oluştu</div>
      <div className="max-w-md text-sm text-ink/55 break-words">{message}</div>
      {onRetry && <button className="btn-primary flex items-center gap-2" onClick={onRetry}><Icon name="refresh" size={15} />Tekrar Dene</button>}
    </div>
  )
}
