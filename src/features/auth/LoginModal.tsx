import { useLocation } from 'react-router'
import { Button, Modal } from '../../shared/ui'
import { LoginPanel } from './LoginPanel'
import styles from './LoginPanel.module.css'

type Props = {
  open: boolean
  reason?: string
  onClose: () => void
}

// 화면을 옮기지 않고 로그인을 안내한다. 로그인을 마치면 지금 화면으로 돌아온다
export function LoginModal({ open, reason, onClose }: Props) {
  const { pathname, search, hash } = useLocation()
  return (
    <Modal
      open={open}
      onClose={onClose}
      className={styles.loginModal}
      title={reason ?? '로그인'}
      actions={<Button variant="ghost" onClick={onClose}>닫기</Button>}
    >
      <p className={styles.note}>
        {reason
          ? '로그인하면 보던 화면으로 바로 돌아와요.'
          : '글과 위키는 로그인 없이 읽을 수 있어요. 좋아요, 써봤어요, 글쓰기는 로그인한 뒤에 할 수 있어요.'}
      </p>
      <LoginPanel returnTo={`${pathname}${search}${hash}`} />
    </Modal>
  )
}
