import { useCallback, useEffect, useRef } from 'react'
import { NavLink, useLocation, useNavigate, type NavLinkProps } from 'react-router'
import { useLoginPrompt, useMe } from '../auth'
import { useToast } from '../../shared/ui'

export function WriteLink(props: NavLinkProps) {
  const { data: me, isPending, isFetching, isError, refetch } = useMe()
  const requestLogin = useLoginPrompt()
  const toast = useToast()
  const location = useLocation()
  const navigate = useNavigate()
  const pendingClick = useRef<string | null>(null)

  const canWrite = useCallback(() => {
    if (!me) {
      requestLogin('AI 커뮤니티에 글을 쓰려면 로그인해 주세요')
      return false
    }
    if (me.status === 'RESTRICTED') {
      toast({ kind: 'error', message: '계정이 제한된 동안에는 읽기만 할 수 있어요' })
      return false
    }
    return true
  }, [me, requestLogin, toast])

  useEffect(() => {
    if (pendingClick.current === null) return
    if (pendingClick.current !== location.key) {
      pendingClick.current = null
      return
    }
    if (isPending || isFetching) return
    pendingClick.current = null
    if (isError) {
      toast({ kind: 'error', message: '로그인 상태를 확인하지 못했어요. 글쓰기를 다시 눌러 주세요.' })
    } else if (canWrite()) {
      void navigate(props.to)
    }
  }, [location.key, isPending, isFetching, isError, canWrite, navigate, props.to, toast])

  return <NavLink {...props} onClick={(event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (isPending || isError) {
      event.preventDefault()
      pendingClick.current = location.key
      if (isError) void refetch({ cancelRefetch: false })
    } else if (!canWrite()) {
      event.preventDefault()
    }
  }} />
}
