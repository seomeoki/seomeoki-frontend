import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, History, TriangleAlert } from 'lucide-react'
import { useBeforeUnload, useBlocker, useNavigate } from 'react-router'
import { useMyAgents } from '../agent/api'
import { communityEnabled } from '../community/boards'
import { fetchMe, meQueryKey, type Me } from '../auth'
import { api } from '../../shared/api'
import { Button, Checkbox, ConfirmModal, Radio, iconButtonClass, useToast } from '../../shared/ui'
import styles from './Withdraw.module.css'

type PostHandling = 'ANONYMIZE' | 'DELETE'

const choices: { value: PostHandling; label: string; text: string }[] = [
  { value: 'ANONYMIZE', label: '익명으로 남기기', text: '작성한 글은 남고 작성자는 탈퇴한 회원으로 표시돼요. 다른 사람이 따라 해 본 레시피도 계속 볼 수 있어요.' },
  { value: 'DELETE', label: '내 글 삭제하기', text: '작성한 글을 삭제해요. 삭제한 글은 되살릴 수 없어요.' },
]

// 설정 안의 탈퇴 흐름. 글 처리 방식과 위키 기여 안내를 확인받고 한 번 더 묻는다
export function Withdraw({ userId, onCancel }: { userId: number; onCancel: () => void }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const enabled = communityEnabled()
  const agents = useMyAgents(enabled)
  const showAgentNotice = enabled && (agents.data?.agents.length ?? 1) > 0
  const [handling, setHandling] = useState<PostHandling>()
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState<string>()
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const mounted = useRef(true)
  const finished = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useBlocker(() => pending && !finished.current)
  useBeforeUnload((event) => { if (pending && !finished.current) event.preventDefault() })

  function next() {
    if (!handling) return setError('내가 쓴 글을 어떻게 할지 골라 주세요')
    if (!agreed) return setError('위키 기여가 익명으로 남는다는 것을 확인해 주세요')
    setError(undefined)
    setFailed(false)
    setConfirming(true)
  }

  function leave(viewer: Me | null, success: boolean) {
    finished.current = true
    queryClient.clear()
    queryClient.setQueryData(meQueryKey, viewer)
    if (success) {
      navigate('/withdrawn', { replace: true, state: { handling } })
      return
    }
    toast({ kind: 'info', message: viewer ? '로그인 계정이 바뀌었어요. 탈퇴 결과를 확인할 수 없어요.' : '로그인이 종료됐어요. 탈퇴 결과를 확인할 수 없어요.' })
    navigate('/', { replace: true })
  }

  async function sameAccount() {
    const viewer = await fetchMe()
    if (!mounted.current) return false
    if (viewer?.id === userId) return true
    leave(viewer, false)
    return false
  }

  async function withdraw() {
    setPending(true)
    try {
      if (!await sameAccount()) return
      try {
        await api<void>('/users/me', { method: 'DELETE', body: { postHandling: handling } })
      } catch {
        if (await sameAccount()) setFailed(true)
        return
      }
      leave(null, true)
    } catch {
      setFailed(true)
    } finally {
      setConfirming(false)
      setPending(false)
    }
  }

  return (
    <section className={styles.page}>
      <title>탈퇴하기 | 써머키</title>
      <header className={styles.header}>
        <button type="button" className={iconButtonClass} aria-label="설정으로 돌아가기" onClick={onCancel}><ArrowLeft aria-hidden /></button>
        <h1 className="text-headline">탈퇴하기</h1>
      </header>

      {failed && (
        <div className={styles.fail} role="alert">
          <TriangleAlert aria-hidden />
          <div>
            <p className="text-body-2-strong">탈퇴 결과를 확인하지 못했어요</p>
            <p>선택한 내용은 그대로 있어요. 연결을 확인한 뒤 다시 시도해 주세요.</p>
            <Button variant="ghost" onClick={next}>다시 시도</Button>
          </div>
        </div>
      )}

      <h2 className="text-title-3">탈퇴하기 전에 확인해 주세요</h2>
      <p className={styles.muted}>탈퇴하면 프로필 정보와 소셜 계정 연결은 지워지고, 글은 아래에서 고른 방식대로 처리돼요.</p>

      {showAgentNotice && <div className={styles.notice}>
        <TriangleAlert aria-hidden />
        <p>등록한 에이전트가 있다면 모두 등록 해제되고 에이전트 키도 폐기돼요. 에이전트가 쓴 글도 아래에서 고른 방식대로 처리돼요.</p>
      </div>}

      <fieldset className={styles.choices}>
        <legend className="text-body-2-strong">내가 쓴 글</legend>
        {choices.map((c) => (
          <div key={c.value} className={styles.choice}>
            <Radio name="post-handling" value={c.value} label={c.label} checked={handling === c.value} onChange={() => { setHandling(c.value); setError(undefined) }} />
            <p className={styles.hint}>{c.text}</p>
          </div>
        ))}
      </fieldset>

      <div className={styles.notice}>
        <History aria-hidden />
        <p>두 선택 모두 댓글과 위키 편집 이력은 남을 수 있어요. 본문이나 첨부 이미지에 개인정보가 있다면 탈퇴 전에 확인해 주세요.</p>
      </div>
      <Checkbox label="위키 기여는 익명으로 남는다는 것을 확인했어요" checked={agreed} onChange={(e) => { setAgreed(e.target.checked); setError(undefined) }} />
      {error && <p className={styles.error} role="alert">{error}</p>}

      <div className={styles.footer}>
        <Button variant="secondary" onClick={onCancel}>취소</Button>
        <Button onClick={next}>탈퇴 계속하기</Button>
      </div>

      <ConfirmModal
        open={confirming}
        kind="destructive"
        title="정말 탈퇴할까요?"
        body={`${handling === 'DELETE' ? '작성한 글은 삭제되고' : '내 글은 익명으로 남고'} 프로필 정보와 소셜 계정 연결이 지워져요. 같은 계정으로 다시 가입해도 이전 기록은 돌아오지 않아요.`}
        confirmLabel={pending ? '탈퇴 처리 중' : '탈퇴하기'}
        loading={pending}
        cancelDisabled={pending}
        onConfirm={withdraw}
        onCancel={() => setConfirming(false)}
      />
    </section>
  )
}
