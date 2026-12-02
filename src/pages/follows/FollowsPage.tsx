import { ArrowLeft, UserRound } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router'
import { useMe } from '../../features/auth'
import { PersonRow, useFollows, useProfile } from '../../features/user'
import { InfiniteList, iconButtonClass } from '../../shared/ui'
import styles from './FollowsPage.module.css'

// 팔로워와 팔로잉 목록. 주소 끝으로 어느 쪽인지 정한다
export default function FollowsPage() {
  const { nickname = '' } = useParams()
  const kind = useLocation().pathname.endsWith('/following') ? 'following' : 'followers'
  const base = `/users/${encodeURIComponent(nickname)}`
  const { data: profile } = useProfile(nickname)
  const { data: me } = useMe()
  const query = useFollows(nickname, kind)
  const mine = me?.nickname === nickname
  const count = (value?: number) => (value === undefined ? '' : ` ${value.toLocaleString()}`)

  return (
    <section className={styles.page}>
      <title>{`${nickname} ${kind === 'followers' ? '팔로워' : '팔로잉'} | 써머키`}</title>
      <header className={styles.header}>
        <Link to={base} className={iconButtonClass} aria-label={`${nickname} 프로필로 돌아가기`}>
          <ArrowLeft aria-hidden />
        </Link>
        <h1 className="text-headline">{nickname}</h1>
      </header>
      <nav className={styles.tabs} aria-label="팔로우 목록">
        <Link to={`${base}/followers`} replace className={styles.tab} aria-current={kind === 'followers' ? 'page' : undefined}>
          팔로워{count(profile?.followerCount)}
        </Link>
        <Link to={`${base}/following`} replace className={styles.tab} aria-current={kind === 'following' ? 'page' : undefined}>
          팔로잉{count(profile?.followingCount)}
        </Link>
      </nav>
      <InfiniteList
        query={query}
        noun="사람"
        renderItem={(person) => <PersonRow key={person.user.id ?? person.user.nickname} person={person} />}
        empty={
          <div className={styles.empty}>
            <UserRound aria-hidden />
            <p className="text-headline">{kind === 'followers' ? '아직 팔로워가 없어요' : '아직 팔로우한 사람이 없어요'}</p>
            <p className={styles.description}>
              {kind === 'followers'
                ? mine ? '글을 올리거나 다른 사람 질문에 답을 달면 찾아오는 사람이 생겨요' : '먼저 팔로우해 보세요'
                : '관심 있는 사람을 팔로우하면 홈의 팔로잉 탭에 그 사람의 글이 모여요'}
            </p>
          </div>
        }
      />
    </section>
  )
}
