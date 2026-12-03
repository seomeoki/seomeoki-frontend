import { useEffect, useId, useRef, type ClipboardEventHandler, type ReactNode, type RefObject } from 'react'
import { Link2, TriangleAlert } from 'lucide-react'
import { Button } from './Button'
import styles from './Modal.module.css'

type ModalProps = {
  open: boolean
  onClose: () => void
  title: ReactNode
  icon?: ReactNode
  className?: string
  closeOnBackdrop?: boolean
  children?: ReactNode
  // 아래쪽 단추 줄. 처음 포커스를 받을 요소에 data-autofocus를 둔다
  actions?: ReactNode
  onPaste?: ClipboardEventHandler<HTMLDialogElement>
  returnFocusRef?: RefObject<HTMLElement | null>
}

// 브라우저 dialog의 모달 모드로 바깥을 막고 Esc로 닫는다. 닫히면 열기 전 포커스로 돌아간다
export function Modal({ open, onClose, title, icon, className, children, actions, onPaste, returnFocusRef, closeOnBackdrop = false }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const backdropPressed = useRef(false)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog || !open) return
    const opener = document.activeElement as HTMLElement | null
    const restore = returnFocusRef?.current
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      dialog.close()
      if (restore?.isConnected) restore.focus({ preventScroll: true })
      else opener?.focus()
    }
  }, [open, returnFocusRef])

  return (
    <dialog
      ref={ref}
      onPaste={onPaste}
      onPointerDown={(event) => {
        if (closeOnBackdrop) backdropPressed.current = event.target === event.currentTarget && outsideDialog(event)
      }}
      onClick={(event) => {
        if (closeOnBackdrop && backdropPressed.current && event.target === event.currentTarget && outsideDialog(event)) onClose()
        backdropPressed.current = false
      }}
      className={className ? `${styles.dialog} ${className}` : styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      {open && (
        <>
          <div className={styles.content}>
            <h2 id={titleId} className={styles.heading}>
              {icon}
              {title}
            </h2>
            {children}
          </div>
          {actions && <div className={styles.actions}>{actions}</div>}
        </>
      )}
    </dialog>
  )
}

function outsideDialog(event: { currentTarget: HTMLDialogElement; clientX: number; clientY: number }) {
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
  return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
}

type ConfirmKind = 'default' | 'destructive' | 'link'

type ConfirmModalProps = {
  open: boolean
  kind?: ConfirmKind
  title: string
  body: ReactNode
  // kind가 link일 때 이동할 주소를 글자 그대로 보여 준다
  address?: string
  confirmLabel: string
  cancelLabel?: string
  loading?: boolean
  cancelDisabled?: boolean
  returnFocusRef?: RefObject<HTMLElement | null>
  onConfirm: () => void
  onCancel: () => void
}

const kindIcon: Record<ConfirmKind, ReactNode> = {
  default: null,
  destructive: <TriangleAlert aria-hidden />,
  link: <Link2 aria-hidden />,
}

// 되돌리기 어려운 행동 전에 묻는다. 처음 포커스는 취소 단추에 둔다
export function ConfirmModal({ open, kind = 'default', title, body, address, confirmLabel, cancelLabel = '취소', loading, cancelDisabled = false, onConfirm, onCancel, returnFocusRef }: ConfirmModalProps) {
  return (
    <Modal
      open={open}
      onClose={() => { if (!cancelDisabled) onCancel() }}
      returnFocusRef={returnFocusRef}
      title={title}
      icon={kindIcon[kind]}
      className={styles[kind]}
      actions={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={cancelDisabled} data-autofocus>{cancelLabel}</Button>
          <Button onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </>
      }
    >
      <p className={styles.body}>{body}</p>
      {kind === 'link' && address && <p className={styles.address}>{address}</p>}
    </Modal>
  )
}
