import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { Link, Outlet, useLocation, useMatches, useNavigate } from 'react-router'
import { LoginModal, LoginProvider, rememberReturnTo, takeLoginStarted, takeReturnTo, useSession, useUnreadCount } from '../../features/auth'
import { BottomTab } from './BottomTab'
import { SideMenu } from './SideMenu'
import { TopBar } from './TopBar'
import type { SessionUser } from './navItems'
import styles from './AppLayout.module.css'
import { syncInitialMetadata } from '../initialMetadata'

// 로그인 직후 원래 위치로 돌려보내고, 온보딩 전 회원은 온보딩으로 보낸다
function useAuthRedirect() {
  const { data: me, isPending } = useSession()
  const { pathname, search, hash } = useLocation()
  const requiresMember = useMatches().some((match) => match.handle === 'member')
  const navigate = useNavigate()

  useEffect(() => {
    if (new URLSearchParams(search).has('loginError')) {
      takeLoginStarted()
      navigate('/login?error=1', { replace: true })
      return
    }
    if (!me) return
    const loginFinished = pathname === '/' && takeLoginStarted()
    if (!me.onboarded) {
      if (requiresMember) rememberReturnTo(`${pathname}${search}${hash}`)
      if (loginFinished || requiresMember || pathname === '/login') navigate('/onboarding', { replace: true })
      return
    }
    // 온보딩 화면은 마칠 때 직접 돌려보낸다
    if (pathname === '/onboarding') return
    const returnTo = takeReturnTo()
    if (returnTo && returnTo !== `${pathname}${search}`) navigate(returnTo, { replace: true })
  }, [me, pathname, search, hash, requiresMember, navigate])

  return { me, waitingForMember: requiresMember && (isPending || Boolean(me && !me.onboarded)) }
}

export function AppLayout() {
  const { me, waitingForMember } = useAuthRedirect()
  const user: SessionUser | null = me?.nickname ? { nickname: me.nickname, profileImageUrl: me.profileImageUrl } : null
  const { data: unreadCount = 0 } = useUnreadCount(Boolean(me?.onboarded))
  const [prompt, setPrompt] = useState<{ reason?: string } | null>(null)
  const navigate = useNavigate()
  const { pathname, search, hash } = useLocation()
  useLayoutEffect(() => syncInitialMetadata(pathname), [pathname])
  // 온보딩 중인 회원은 이미 로그인했으므로 온보딩으로 보낸다
  const pendingOnboarding = Boolean(me && !me.onboarded)
  const requestLogin = useCallback((reason?: string) => {
    if (pendingOnboarding) {
      if (pathname !== '/onboarding') rememberReturnTo(`${pathname}${search}${hash}`)
      navigate('/onboarding')
    } else {
      setPrompt({ reason })
    }
  }, [pendingOnboarding, pathname, search, hash, navigate])

  return (
    <LoginProvider requestLogin={requestLogin}>
      <div className={styles.shell}>
        <a className={styles.skipLink} href="#main">본문으로 건너뛰기</a>
        <TopBar user={user} onLogin={() => requestLogin()} />
        <div className={styles.body}>
          <SideMenu user={user} unreadCount={unreadCount} onLogin={() => requestLogin()} />
          <main id="main" className={styles.main} tabIndex={-1}>
            {waitingForMember ? <p role="status">계정을 확인하고 있어요</p> : <Outlet />}
          </main>
        </div>
        <footer className={styles.policyLinks} aria-label="서비스 정책">
          <Link to="/guide/rules">이용 규칙</Link>
          <Link to="/guide/terms">이용약관</Link>
          <Link to="/guide/privacy"><strong>개인정보 처리방침</strong></Link>
          <Link to="/guide/license">위키 기여와 재사용</Link>
          <Link to="/guide/rights">권리침해 신고</Link>
          <Link to="/guide/contact">신고 및 문의</Link>
        </footer>
        <BottomTab user={user} unreadCount={unreadCount} onLogin={() => requestLogin()} />
        <LoginModal open={prompt !== null} reason={prompt?.reason} onClose={() => setPrompt(null)} />
      </div>
    </LoginProvider>
  )
}
