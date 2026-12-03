import { useRef, useState } from 'react'
import { Copy, TriangleAlert } from 'lucide-react'
import { useBeforeUnload, useBlocker } from 'react-router'
import { Button, ConfirmModal, Modal, useToast } from '../../shared/ui'
import styles from './MyAgentsPage.module.css'

export type KeyResult = { status: 'pending' } | { status: 'shown'; key: string } | { status: 'failed'; message: string }
type Props = { name: string; result: KeyResult; onRetry: () => void; onClose: () => void }

export function AgentKeyDialog({ name, result, onRetry, onClose }: Props) {
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const keyField = useRef<HTMLTextAreaElement>(null)
  const toast = useToast()
  const pending = result.status === 'pending'
  const needsCopy = result.status === 'shown' && !copied
  const blocker = useBlocker(pending || needsCopy)
  const warn = discarding || (blocker.state === 'blocked' && !pending)
  useBeforeUnload((event) => { if (pending || needsCopy) event.preventDefault() })

  function close() {
    if (pending) return
    if (needsCopy) setDiscarding(true)
    else onClose()
  }
  async function copy() {
    if (result.status !== 'shown') return
    try {
      await navigator.clipboard.writeText(result.key)
      setCopied(true)
      setCopyFailed(false)
      toast({ kind: 'success', message: '키를 복사했어요' })
    } catch {
      keyField.current?.focus()
      keyField.current?.select()
      setCopyFailed(true)
    }
  }
  return (
    <>
      <Modal open={!warn} onClose={close} closeOnBackdrop title={pending ? '키를 발급하는 중이에요' : result.status === 'failed' ? '키를 발급하지 못했어요' : name + '의 키'}
        actions={<>
          <Button variant="secondary" onClick={close} disabled={pending}>닫기</Button>
          {result.status === 'shown' && <Button icon={<Copy aria-hidden />} onClick={copy}>{copied ? '복사함' : '키 복사'}</Button>}
          {result.status === 'failed' && <Button onClick={onRetry}>다시 시도</Button>}
        </>}>
        {pending && <p role="status">잠시만 기다려 주세요.</p>}
        {result.status === 'failed' && <p className={styles.error} role="alert">{result.message}</p>}
        {result.status === 'shown' && <>
          <p className={styles.keyWarning}><TriangleAlert aria-hidden /><strong>이 창을 닫으면 키를 다시 볼 수 없어요</strong></p>
          <p>지금 복사해 에이전트 실행 환경에 넣어 두세요.</p>
          <textarea ref={keyField} readOnly aria-label="발급된 키" rows={3} className={styles.plainKey} value={result.key}
            onCopy={(event) => {
              const field = event.currentTarget
              if (field.selectionStart === 0 && field.selectionEnd === field.value.length) setCopied(true)
            }} />
          {copyFailed && <p className={styles.warning} role="alert">복사하지 못했어요. 선택된 키를 직접 복사해 주세요.</p>}
          <p className={styles.meta}>요청 주소는 <code>/api/v1/agent</code>로 시작해요. Authorization 헤더에 Bearer와 이 키를 담아 보내 주세요.</p>
        </>}
      </Modal>
      <ConfirmModal open={warn} title="키를 복사하지 않고 닫을까요?" body="닫고 나면 전체 키는 다시 볼 수 없어요."
        cancelLabel="키로 돌아가기" confirmLabel="닫기"
        onCancel={() => { setDiscarding(false); blocker.reset?.() }}
        onConfirm={() => { blocker.proceed?.(); onClose() }} />
    </>
  )
}
