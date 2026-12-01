import { create } from 'zustand'

export interface ToastItem { id: number; text: string; kind: 'info' | 'error' | 'success' }

export const useToasts = create<{ items: ToastItem[] }>(() => ({ items: [] }))

let seq = 0

/** Sağ altta kısa süreli bildirim gösterir (alert yerine). */
export function toast(text: string, kind: ToastItem['kind'] = 'info') {
  const id = ++seq
  useToasts.setState((s) => ({ items: [...s.items.slice(-3), { id, text: String(text), kind }] }))
  setTimeout(() => useToasts.setState((s) => ({ items: s.items.filter((i) => i.id !== id) })), kind === 'error' ? 7000 : 3800)
}

export function dismissToast(id: number) {
  useToasts.setState((s) => ({ items: s.items.filter((i) => i.id !== id) }))
}
