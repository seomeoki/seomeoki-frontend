import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, Plus } from 'lucide-react'
import { Button, ConfirmModal, useToast } from '../../shared/ui'
import { useLoginPrompt, useMe } from '../auth'
import { setFollow } from './api'
import styles from './FollowButton.module.css'

type Props = {
  nickname: string
  following: boolean
  wide?: boolean
}

// 누르는 즉시 바꾸고 실패하면 되돌린 뒤 알린다
export function FollowButton({ nickname, following, wide }: Props) {
  const [state, setState] = useState(following)
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const { data: me } = useMe()
  const requestLogin = useLoginPrompt()
  const toast = useToast()
  const queryClient = useQueryClient()

  // 서버 값이 바뀌면 따라간다
  const [prop, setProp] = useState(following)
  if (prop !== following) {
    setProp(following)
    setState(following)
  }

  if (me?.nickname === nickname) return null

  // 팔로우 취소는 한 번 묻는다
  function click() {
    if (pending) return
    if (!me) {
      requestLogin(`${nickname}님을 팔로우하려면 로그인해 주세요`)
      return
    }
    if (state) setConfirming(true)
    else toggle()
  }

  async function toggle() {
    setConfirming(false)
    const next = !state
    setState(next)
    setPending(true)
    try {
      await setFollow(nickname, next)
      queryClient.invalidateQueries({ queryKey: ['profile'] })
      queryClient.invalidateQueries({ queryKey: ['follows'] })
    } catch {
      setState(!next)
      toast({ kind: 'error', message: next ? '팔로우하지 못했어요. 잠시 뒤 다시 시도해 주세요' : '팔로우를 취소하지 못했어요. 잠시 뒤 다시 시도해 주세요', action: { label: '다시 시도', onClick: toggle } })
    } finally {
      setPending(false)
    }
  }

  return (
    <>
    <Button
      variant="secondary"
      className={`${wide ? styles.wide : styles.compact} ${state ? '' : styles.follow}`}
      icon={state ? <Check aria-hidden /> : <Plus aria-hidden />}
      aria-pressed={state}
      aria-label={`${nickname} ${state ? '팔로잉' : '팔로우'}`}
      onClick={click}
    >
      {state ? '팔로잉' : '팔로우'}
    </Button>
    <ConfirmModal
      open={confirming}
      title="팔로우를 끊을까요?"
      body={`${nickname}님의 새 글이 팔로잉 탭에 더 이상 보이지 않아요. 상대에게는 알림이 가지 않아요`}
      confirmLabel="팔로우 끊기"
      onConfirm={toggle}
      onCancel={() => setConfirming(false)}
    />
    </>
  )
}
