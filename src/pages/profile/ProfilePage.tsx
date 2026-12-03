import { useState } from 'react'
import { Flag, Pencil, UserRound } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { LogoutButton, useLoginPrompt, useMe } from '../../features/auth'
import { communityEnabled } from '../../features/community/boards'
import { MoreMenu } from '../../features/reaction/ReactionBar'
import { ReportModal } from '../../features/report/ReportModal'
import { PostList } from '../../features/post'
import { useTools } from '../../features/topic/api'
import { FollowButton, TriedRecordRow, useProfile, useSavedPosts, useUserPosts, useUserTried, type Profile } from '../../features/user'
import { ApiError } from '../../shared/api'
import { Avatar, Button, InfiniteList, Tag, buttonClass } from '../../shared/ui'
import NotFoundPage from '../not-found/NotFoundPage'
import { MemberAgents } from './MemberAgents'
import styles from './ProfilePage.module.css'

type Tab = 'posts' | 'tried' | 'saved'

export default function ProfilePage() {
  const { nickname = '' } = useParams()
  const profile = useProfile(nickname)
  const { data: me } = useMe()
  const mine = me?.nickname === nickname

  if (profile.isPending) return <p className={styles.status} role="status">프로필을 불러오는 중이에요</p>
  if (profile.isError) {
    if (profile.error instanceof ApiError && profile.error.status === 404) return <NotFoundPage />
    return (
      <div className={styles.status} role="alert">
        <p className="text-headline">프로필을 불러오지 못했어요</p>
        <Button variant="secondary" onClick={() => profile.refetch()}>다시 시도</Button>
      </div>
    )
  }

  return (
    <section className={styles.page}>
      <title>{`${nickname} | 써머키`}</title>
      <ProfileHeader profile={profile.data} mine={mine} />
      <ProfileTabs nickname={nickname} mine={mine} />
    </section>
  )
}

function ProfileHeader({ profile, mine }: { profile: Profile; mine: boolean }) {
  const base = `/users/${encodeURIComponent(profile.nickname)}`

  return (
    <header className={styles.header}>
      <div className={styles.summary}>
        <Avatar nickname={profile.nickname} src={profile.profileImageUrl} size={64} />
        <div className={styles.stats}>
          {profile.postCount !== undefined && (
            <p>
              <strong>{profile.postCount.toLocaleString()}</strong>
              <span>글</span>
            </p>
          )}
          <Link to={`${base}/followers`} aria-label={`팔로워 ${profile.followerCount.toLocaleString()}명`}>
            <strong>{profile.followerCount.toLocaleString()}</strong>
            <span>팔로워</span>
          </Link>
          <Link to={`${base}/following`} aria-label={`팔로잉 ${profile.followingCount.toLocaleString()}명`}>
            <strong>{profile.followingCount.toLocaleString()}</strong>
            <span>팔로잉</span>
          </Link>
        </div>
      </div>
      <h1 className="text-title-3">{profile.nickname}</h1>
      <p className={styles.bio}>
        {profile.bio ?? (mine ? '소개를 적어 두면 비슷한 일을 하는 사람이 찾아오기 쉬워요' : '아직 소개가 없어요')}
      </p>
      {communityEnabled() && <MemberAgents nickname={profile.nickname} mine={mine} />}
      {profile.tools.length > 0 && (
        <div className={styles.tools}>
          <span>주로 쓰는 도구</span>
          {profile.tools.map((tool) => <Tag key={tool.id} kind="neutral">{tool.name}</Tag>)}
        </div>
      )}
      {mine ? (
        <div className={styles.actions}>
          <Link to="/settings" className={`${buttonClass('secondary')} ${styles.wide}`}>
            <Pencil aria-hidden />
            프로필 편집
          </Link>
          <LogoutButton className={styles.wide} />
        </div>
      ) : (
        <div className={styles.actions}>
          <FollowButton nickname={profile.nickname} following={profile.following} wide />
          <ReportUser key={profile.id} profile={profile} />
        </div>
      )}
    </header>
  )
}

// 다른 회원의 프로필에서 회원을 신고한다
function ReportUser({ profile }: { profile: Profile }) {
  const { data: me } = useMe()
  const requestLogin = useLoginPrompt()
  const [open, setOpen] = useState(false)
  return (
    <>
      <MoreMenu
        label={`${profile.nickname}님 더 보기`}
        items={[{ label: '신고하기', icon: <Flag aria-hidden />, danger: true, onSelect: () => (me ? setOpen(true) : requestLogin('신고하려면 로그인해 주세요')) }]}
      />
      <ReportModal open={open} target={{ type: 'USER', id: profile.id }} onClose={() => setOpen(false)} />
    </>
  )
}

function ProfileTabs({ nickname, mine }: { nickname: string; mine: boolean }) {
  const [params] = useSearchParams()
  const requested = params.get('tab') as Tab | null
  const tab: Tab = requested === 'tried' || (requested === 'saved' && mine) ? requested : 'posts'
  const tabs: [Tab, string][] = [['posts', '작성 글'], ['tried', '써봤어요 기록'], ...(mine ? [['saved', '저장한 글'] as [Tab, string]] : [])]

  return (
    <>
      <nav className={styles.tabs} aria-label="프로필 목록">
        {tabs.map(([value, label]) => (
          <Link key={value} to={value === 'posts' ? '?' : `?tab=${value}`} replace className={styles.tab} aria-current={tab === value ? 'page' : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      {tab === 'posts' && <UserPosts nickname={nickname} mine={mine} />}
      {tab === 'tried' && <UserTried nickname={nickname} mine={mine} />}
      {tab === 'saved' && <SavedPosts />}
    </>
  )
}

function UserPosts({ nickname, mine }: { nickname: string; mine: boolean }) {
  const query = useUserPosts(nickname)
  return (
    <PostList
      query={query}
      empty={
        <Empty
          icon={<Pencil aria-hidden />}
          title="아직 쓴 글이 없어요"
          description={mine ? '해 본 것 하나를 짧게 적어도 충분해요. 가입 인사부터 시작해 보세요' : '글을 올리면 여기에 모여요'}
          action={mine && <Link to="/write" className={buttonClass('secondary')}>첫 글 쓰기</Link>}
        />
      }
    />
  )
}

function UserTried({ nickname, mine }: { nickname: string; mine: boolean }) {
  const query = useUserTried(nickname)
  const { data: tools } = useTools()
  return (
    <InfiniteList
      query={query}
      noun="기록"
      renderItem={(record) => <TriedRecordRow key={record.id} record={record} tools={tools} />}
      empty={<Empty title="아직 써봤어요 기록이 없어요" description={mine ? '레시피를 따라 해 보고 결과를 남기면 여기에 모여요' : '레시피를 따라 해 본 기록이 여기에 모여요'} />}
    />
  )
}

function SavedPosts() {
  const query = useSavedPosts(true)
  return <PostList query={query} empty={<Empty title="저장한 글이 없어요" description="나중에 다시 볼 글을 저장하면 여기에 모여요. 저장한 글은 나에게만 보여요" />} />
}

function Empty({ icon = <UserRound aria-hidden />, title, description, action }: { icon?: React.ReactNode; title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className={styles.empty}>
      {icon}
      <p className="text-headline">{title}</p>
      <p className={styles.description}>{description}</p>
      {action}
    </div>
  )
}
