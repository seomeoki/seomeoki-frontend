import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Clock, TriangleAlert } from 'lucide-react'
import styles from './Toast.module.css'

import { ToastContext, type ToastKind, type ToastOptions } from './toastContext'

type ToastItem = ToastOptions & { id: number }

const icons: Record<ToastKind, ReactNode> = {
  success: <Check aria-hidden />,
  error: <TriangleAlert aria-hidden />,
  info: <Clock aria-hidden />,
}

// 단추가 있으면 눌러 볼 시간을 더 준다
const DURATION = 3000
const DURATION_WITH_ACTION = 6000

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(0)

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id))
  }, [])

  const show = useCallback((options: ToastOptions) => {
    const id = nextId.current++
    // 한 번에 하나만 보여 준다
    setItems([{ kind: 'success', ...options, id }])
  }, [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className={styles.region} role="status" aria-live="polite">
        {items.map((item) => (
          <ToastView key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  )
}

function ToastView({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused) return
    const timer = setTimeout(() => onDismiss(item.id), item.action ? DURATION_WITH_ACTION : DURATION)
    return () => clearTimeout(timer)
  }, [item, onDismiss, paused])

  return (
    <div
      className={styles.toast}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {icons[item.kind ?? 'success']}
      <p className={styles.message}>{item.message}</p>
      {item.action && (
        <button
          type="button"
          className={styles.action}
          onClick={() => {
            item.action?.onClick()
            onDismiss(item.id)
          }}
        >
          {item.action.label}
        </button>
      )}
    </div>
  )
}

