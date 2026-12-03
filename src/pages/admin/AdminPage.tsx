import { useEffect, useState } from 'react'
import { Lock, Monitor } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { LoginRequired, useMe } from '../../features/auth'
import { HiddenPostsPanel, PinsPanel } from '../../features/admin/PostPanels'
import { communityEnabled } from '../../features/community/boards'
import { AgentsPanel } from '../../features/admin/AgentsPanel'
import { ReportsPanel } from '../../features/admin/ReportsPanel'
import { SearchLogsPanel, TaxonomyPanel, UsersPanel, WikiPanel } from '../../features/admin/OtherPanels'
import NotFoundPage from '../not-found/NotFoundPage'
import styles from '../../features/admin/Admin.module.css'
import { Button, buttonClass } from '../../shared/ui'

const sections = {
  reports: { label: '신고 처리', Panel: ReportsPanel },
  agents: { label: '에이전트 관리', Panel: AgentsPanel },
  hidden: { label: '숨긴 글', Panel: HiddenPostsPanel },
  users: { label: '계정 제한', Panel: UsersPanel },
  pins: { label: '글 고정', Panel: PinsPanel },
  taxonomy: { label: '분류 관리', Panel: TaxonomyPanel },
  wiki: { label: '위키 최근 수정과 잠금', Panel: WikiPanel },
  search: { label: '결과 없는 검색어', Panel: SearchLogsPanel },
} as const
type Section = keyof typeof sections

// 표가 많아 앱의 왼쪽 메뉴와 함께 들어가는 너비부터 연다
const WIDE = '(min-width: 1024px)'

function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia?.(WIDE).matches ?? true)
  useEffect(() => {
    const query = window.matchMedia?.(WIDE)
    if (!query) return
    const update = () => setWide(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return wide
}

export default function AdminPage() {
  const { data: me, isPending, isError, refetch } = useMe()
  const [params] = useSearchParams()
  const wide = useWide()
  const { pathname } = useLocation()
  const tab = (pathname === '/admin/agents' && communityEnabled() ? 'agents' : params.get('tab') ?? 'reports') as Section
  const current = Object.hasOwn(sections, tab) && (tab !== 'agents' || communityEnabled()) ? sections[tab] : sections.reports

  if (pathname === '/admin/agents' && !communityEnabled()) return <NotFoundPage />
  if (isPending) return <p className={styles.muted} role="status">불러오는 중이에요</p>
  if (isError) {
    return (
      <section className={styles.state} role="alert">
        <h1 className="text-headline">로그인 상태를 확인하지 못했어요</h1>
        <Button variant="secondary" onClick={() => refetch()}>다시 시도</Button>
      </section>
    )
  }
  if (!me) return <LoginRequired title="운영자로 로그인해 주세요" description="운영 화면은 운영자만 볼 수 있어요" />
  if (me.role !== 'ADMIN' || me.status !== 'ACTIVE') {
    return (
      <section className={styles.state}>
        <title>권한 없음 | 써머키</title>
        <Lock aria-hidden />
        <h1 className="text-headline">운영자만 볼 수 있는 화면이에요</h1>
        <p className={styles.muted}>{me.status === 'RESTRICTED' ? '계정이 제한되어 운영 화면을 쓸 수 없어요.' : '이 화면을 볼 권한이 없어요. 주소를 확인해 주세요.'}</p>
        <Link to="/" className={buttonClass('primary')}>홈으로 가기</Link>
      </section>
    )
  }
  if (!wide) {
    return (
      <section className={styles.state}>
        <title>운영 | 써머키</title>
        <Monitor aria-hidden />
        <h1 className="text-headline">넓은 화면에서 열어 주세요</h1>
        <p className={styles.muted}>운영 화면은 표가 많아 태블릿이나 컴퓨터처럼 넓은 화면에서 쓸 수 있어요.</p>
        <Link to="/" className={buttonClass('secondary')}>홈으로 가기</Link>
      </section>
    )
  }
  const Panel = current.Panel
  return (
    <div className={styles.layout} data-admin-page>
      <title>{`${current.label} | 써머키 운영`}</title>
      <nav className={styles.nav} aria-label="운영 메뉴">
        <span className={styles.navTitle}>운영</span>
        {(Object.keys(sections) as Section[]).filter((key) => key !== 'agents' || communityEnabled()).map((key) => (
          <Link key={key} to={key === 'agents' ? '/admin/agents' : `/admin?tab=${key}`} className={styles.navLink} aria-current={sections[key] === current ? 'page' : undefined}>
            {sections[key].label}
          </Link>
        ))}
      </nav>
      <Panel />
    </div>
  )
}
