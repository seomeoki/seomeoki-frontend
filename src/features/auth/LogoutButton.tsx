import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { LogOut } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button, ConfirmModal, useToast } from '../../shared/ui'
import { logout, meQueryKey } from './api'

// 한 번 확인받고 로그아웃한 뒤 방문자 상태로 홈에 간다
export function LogoutButton({ onLeave, className }: { onLeave?: () => void; className?: string }) {
  const [state, setState] = useState<'confirm' | 'pending' | null>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()

  async function confirm() {
    setState('pending')
    try {
      await logout()
      onLeave?.()
      queryClient.clear()
      queryClient.setQueryData(meQueryKey, null)
      navigate('/', { replace: true })
    } catch {
      setState(null)
      toast({ kind: 'error', message: '로그아웃하지 못했어요. 잠시 뒤 다시 시도해 주세요' })
    }
  }

  return (
    <>
      <Button variant="secondary" className={className} icon={<LogOut aria-hidden />} onClick={() => setState('confirm')}>로그아웃</Button>
      <ConfirmModal
        open={state !== null}
        title="로그아웃할까요?"
        body="다시 로그인하면 쓰던 임시 저장 글과 저장한 글이 그대로 있어요"
        confirmLabel="로그아웃"
        loading={state === 'pending'}
        onConfirm={confirm}
        onCancel={() => setState(null)}
      />
    </>
  )
}
