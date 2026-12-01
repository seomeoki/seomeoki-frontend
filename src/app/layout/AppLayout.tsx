import { useState } from 'react'
import { Outlet } from 'react-router'
import { BottomTab } from './BottomTab'
import { LoginModal } from './LoginModal'
import { SideMenu } from './SideMenu'
import { TopBar } from './TopBar'
import type { SessionUser } from './navItems'
import styles from './AppLayout.module.css'

type Props = {
  // 로그인 상태는 현재 사용자 조회 작업에서 연결한다. 그 전까지는 방문자로 그린다
  user?: SessionUser | null
  unreadCount?: number
}

export function AppLayout({ user = null, unreadCount = 0 }: Props) {
  const [loginOpen, setLoginOpen] = useState(false)
  const openLogin = () => setLoginOpen(true)

  return (
    <div className={styles.shell}>
      <a className={styles.skipLink} href="#main">본문으로 건너뛰기</a>
      <TopBar user={user} onLogin={openLogin} />
      <div className={styles.body}>
        <SideMenu user={user} unreadCount={unreadCount} onLogin={openLogin} />
        <main id="main" className={styles.main} tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      <BottomTab user={user} unreadCount={unreadCount} onLogin={openLogin} />
      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
    </div>
  )
}
