import { createContext, useContext } from 'react'

export type ToastKind = 'success' | 'error' | 'info'

export type ToastOptions = {
  kind?: ToastKind
  message: string
  // 실패 알림의 다시 시도 같은 단추
  action?: { label: string; onClick: () => void }
}

export const ToastContext = createContext<((options: ToastOptions) => void) | null>(null)

export function useToast() {
  const show = useContext(ToastContext)
  if (!show) throw new Error('ToastProvider 안에서 써야 한다')
  return show
}
