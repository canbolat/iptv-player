import { dismissToast, useToasts } from '../toast'
import Icon from './Icon'

const STYLE = {
  info: { bar: 'bg-accent', icon: 'info' as const, tint: 'text-accent' },
  success: { bar: 'bg-emerald-500', icon: 'check' as const, tint: 'text-emerald-500' },
  error: { bar: 'bg-red-500', icon: 'alert' as const, tint: 'text-red-500' }
}

export default function Toasts() {
  const items = useToasts((s) => s.items)
  return (
    <div className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2 w-[min(380px,calc(100vw-2rem))] pointer-events-none">
      {items.map((t) => {
        const st = STYLE[t.kind]
        return (
          <button key={t.id} onClick={() => dismissToast(t.id)}
            className="toast-in pointer-events-auto relative text-left flex items-start gap-3 pl-4 pr-3 py-3 rounded-xl bg-panel border border-line shadow-2xl overflow-hidden">
            <span className={`absolute left-0 top-0 bottom-0 w-1 ${st.bar}`} />
            <Icon name={st.icon} size={18} className={`mt-0.5 ${st.tint}`} />
            <span className="text-sm text-ink/90 break-words min-w-0 flex-1">{t.text}</span>
          </button>
        )
      })}
    </div>
  )
}
