import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { LoginModal, LoginPromptContext, takeReturnTo, useMe, useUnreadCount } from '../../features/auth'
import { BottomTab } from './BottomTab'
import { SideMenu } from './SideMenu'
import { TopBar } from './TopBar'
import type { SessionUser } from './navItems'
import styles from './AppLayout.module.css'

// 로그인 직후 원래 위치로 돌려보내고, 온보딩 전 회원은 온보딩으로 보낸다
function useAuthRedirect() {
  const { data: me } = useMe()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (new URLSearchParams(search).has('loginError')) {
      navigate('/login?error=1', { replace: true })
      return
    }
    if (!me) return
    if (!me.onboarded) {
      if (pathname !== '/onboarding') navigate('/onboarding', { replace: true })
      return
    }
    // 온보딩 화면은 마칠 때 직접 돌려보낸다
    if (pathname === '/onboarding') return
    const returnTo = takeReturnTo()
    if (returnTo && returnTo !== `${pathname}${search}`) navigate(returnTo, { replace: true })
  }, [me, pathname, search, navigate])

  return me
}

export function AppLayout() {
  const me = useAuthRedirect()
  const user: SessionUser | null = me?.nickname ? { nickname: me.nickname, profileImageUrl: me.profileImageUrl } : null
  const { data: unreadCount = 0 } = useUnreadCount(Boolean(me?.onboarded))
  const [prompt, setPrompt] = useState<{ reason?: string } | null>(null)
  const navigate = useNavigate()
  // 온보딩 중인 회원은 이미 로그인했으므로 온보딩으로 보낸다
  const pendingOnboarding = Boolean(me && !me.onboarded)
  const requestLogin = useCallback((reason?: string) => (pendingOnboarding ? navigate('/onboarding') : setPrompt({ reason })), [pendingOnboarding, navigate])

  return (
    <LoginPromptContext value={requestLogin}>
      <div className={styles.shell}>
        <a className={styles.skipLink} href="#main">본문으로 건너뛰기</a>
        <TopBar user={user} onLogin={() => requestLogin()} />
        <div className={styles.body}>
          <SideMenu user={user} unreadCount={unreadCount} onLogin={() => requestLogin()} />
          <main id="main" className={styles.main} tabIndex={-1}>
            <Outlet />
          </main>
        </div>
        <BottomTab user={user} unreadCount={unreadCount} onLogin={() => requestLogin()} />
        <LoginModal open={prompt !== null} reason={prompt?.reason} onClose={() => setPrompt(null)} />
      </div>
    </LoginPromptContext>
  )
}
