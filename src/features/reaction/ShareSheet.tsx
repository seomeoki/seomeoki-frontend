import { Link2, Share2 } from 'lucide-react'
import { Button, Modal, useToast } from '../../shared/ui'
import { copyLink } from './share'
import styles from './ReactionBar.module.css'

type Props = {
  open: boolean
  title: string
  url: string
  onClose: () => void
}

// 링크 복사와 기기 공유. 기기 공유가 없는 브라우저에서는 링크 복사만 보인다
export function ShareSheet({ open, title, url, onClose }: Props) {
  const toast = useToast()
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function shareNative() {
    try {
      await navigator.share({ title, url })
      onClose()
    } catch (error) {
      if ((error as Error).name !== 'AbortError') toast({ kind: 'error', message: '다른 앱으로 보내지 못했어요. 링크를 복사해 주세요' })
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="공유하기" actions={<Button variant="secondary" onClick={onClose} data-autofocus>닫기</Button>}>
      <div className={styles.sharePreview}>
        <p className="text-body-2-strong">{title}</p>
        <p className={styles.shareUrl}>{url.replace(/^https?:\/\//, '')}</p>
      </div>
      <div className={styles.shareActions}>
        <button type="button" className={styles.item} onClick={async () => { await copyLink(url, toast); onClose() }}>
          <Link2 aria-hidden />링크 복사
        </button>
        {canShare && (
          <button type="button" className={styles.item} onClick={shareNative}>
            <Share2 aria-hidden />다른 앱으로 보내기
          </button>
        )}
      </div>
    </Modal>
  )
}
