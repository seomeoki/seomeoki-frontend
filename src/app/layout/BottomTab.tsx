import { LogIn } from 'lucide-react'
import { NavLink, useLocation } from 'react-router'
import { WriteLink } from '../../features/community/WriteLink'
import { mainNavItems, type SessionUser } from './navItems'
import styles from './BottomTab.module.css'

type Props = {
  user: SessionUser | null
  unreadCount: number
  onLogin: () => void
}

// 좁은 화면의 아래쪽 주 메뉴
export function BottomTab({ user, unreadCount, onLogin }: Props) {
  const { pathname, search } = useLocation()
  return (
    <nav className={styles.tab} aria-label="주 메뉴">
      <ul className={styles.list}>
        {mainNavItems(user, unreadCount, pathname, search).map(({ label, compactLabel, to, icon: Icon, end, badge }) => {
          const ItemLink = to.startsWith('/community/write') ? WriteLink : NavLink
          return (
            <li key={to}>
              <ItemLink to={to} end={end} className={styles.item} aria-label={compactLabel ? label : undefined}>
                <span className={styles.icon}>
                  <Icon aria-hidden />
                  {badge ? <span className={styles.badge} aria-hidden>{badge > 99 ? '99+' : badge}</span> : null}
                </span>
                {compactLabel ?? label}
                {badge ? <span className="visually-hidden">, {badge}개 안 읽음</span> : null}
              </ItemLink>
            </li>
          )
        })}
        {!user && (
          <li>
            <button type="button" className={styles.item} onClick={onLogin}>
              <span className={styles.icon}>
                <LogIn aria-hidden />
              </span>
              로그인
            </button>
          </li>
        )}
      </ul>
    </nav>
  )
}
