import { useRef } from 'react'
import { ChevronRight, Menu, Pencil, Search } from 'lucide-react'
import { Form, Link, NavLink, useLocation } from 'react-router'
import { writeDestination } from '../../features/community/boards'
import { WriteLink } from '../../features/community/WriteLink'
import { Avatar, Button, IconButton, buttonClass, iconButtonClass } from '../../shared/ui'
import { secondaryNavItems, type SessionUser } from './navItems'
import styles from './TopBar.module.css'

type Props = {
  user: SessionUser | null
  onLogin: () => void
}

const MENU_ID = 'secondary-menu'

export function TopBar({ user, onLogin }: Props) {
  const { pathname, search } = useLocation()
  const writeTo = writeDestination(pathname, search)
  const WriteButton = writeTo.startsWith('/community/write') ? WriteLink : Link
  const menuRef = useRef<HTMLDivElement>(null)
  const closeMenu = () => menuRef.current?.hidePopover()

  return (
    <header className={styles.bar}>
      <div className={styles.left}>
        <Link to="/" className={styles.logo}>써머키</Link>
        <nav className={styles.links} aria-label="보조 메뉴">
          {secondaryNavItems
            .filter((item) => item.to !== '/search')
            .map((item) => (
              <NavLink key={item.to} to={item.to} className={styles.navLink}>{item.label}</NavLink>
            ))}
        </nav>
      </div>

      <div className={styles.right}>
        <Form role="search" action="/search" className={styles.search}>
          <Search aria-hidden />
          <input type="search" name="q" placeholder="하고 싶은 일이나 도구로 찾아보기" aria-label="검색어" />
        </Form>

        <span className={styles.narrow}>
          <Link to="/search" className={iconButtonClass} aria-label="검색">
            <Search aria-hidden />
          </Link>
          <IconButton label="보조 메뉴 열기" icon={<Menu />} popoverTarget={MENU_ID} />
        </span>
        <div ref={menuRef} id={MENU_ID} popover="auto" className={styles.menu}>
          <nav aria-label="보조 메뉴">
            {secondaryNavItems.map((item) => (
              <Link key={item.to} to={item.to} className={styles.menuItem} onClick={closeMenu}>
                <span>{item.label}</span>
                <ChevronRight aria-hidden />
              </Link>
            ))}
          </nav>
        </div>

        {user ? (
          <span className={styles.wide}>
            <WriteButton to={writeTo} className={buttonClass('primary')}>
              <Pencil aria-hidden />
              글쓰기
            </WriteButton>
            <Link to={`/users/${encodeURIComponent(user.nickname)}`} className={styles.avatarLink} aria-label="내 프로필">
              <Avatar nickname={user.nickname} src={user.profileImageUrl} size={32} />
            </Link>
          </span>
        ) : (
          <>
            <span className={styles.narrow}>
              <Button variant="ghost" onClick={onLogin}>로그인</Button>
            </span>
            <span className={styles.wide}>
              <Button onClick={onLogin}>로그인</Button>
            </span>
          </>
        )}
      </div>
    </header>
  )
}
