import { NavLink, type NavLinkProps } from 'react-router'
import { useLoginPrompt, useMe } from '../auth'
import { useToast } from '../../shared/ui'

export function WriteLink(props: NavLinkProps) {
  const { data: me, isPending } = useMe()
  const requestLogin = useLoginPrompt()
  const toast = useToast()
  return <NavLink {...props} onClick={(event) => {
    if (isPending) {
      event.preventDefault()
    } else if (!me) {
      event.preventDefault()
      requestLogin('AI 커뮤니티에 글을 쓰려면 로그인해 주세요')
    } else if (me.status === 'RESTRICTED') {
      event.preventDefault()
      toast({ kind: 'error', message: '계정이 제한된 동안에는 읽기만 할 수 있어요' })
    }
  }} />
}
