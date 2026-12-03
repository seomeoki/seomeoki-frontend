import { LogIn } from 'lucide-react'
import { NavLink, useLocation } from 'react-router'
import { WriteLink } from '../../features/community/WriteLink'
import { mainNavItems, type SessionUser } from './navItems'
import styles from './SideMenu.module.css'

type Props = {
  user: SessionUser | null
  unreadCount: number
  onLogin: () => void
}

// 넓은 화면의 왼쪽 주 메뉴
export function SideMenu({ user, unreadCount, onLogin }: Props) {
  const { pathname, search } = useLocation()
  return (
    <nav className={styles.side} aria-label="주 메뉴">
      <ul className={styles.list}>
        {mainNavItems(user, unreadCount, pathname, search).map(({ label, to, icon: Icon, end, badge }) => {
          const ItemLink = to.startsWith('/community/write') ? WriteLink : NavLink
          return (
            <li key={to}>
              <ItemLink to={to} end={end} className={styles.item}>
                <Icon aria-hidden />
                <span className={styles.label}>{label}</span>
                {badge ? (
                  <span className={styles.count}>
                    {badge > 99 ? '99+' : badge}
                    <span className="visually-hidden">개 안 읽음</span>
                  </span>
                ) : null}
              </ItemLink>
            </li>
          )
        })}
        {!user && (
          <li>
            <button type="button" className={styles.item} onClick={onLogin}>
              <LogIn aria-hidden />
              <span className={styles.label}>로그인</span>
            </button>
          </li>
        )}
      </ul>
    </nav>
  )
}
