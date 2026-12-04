import { useState } from 'react'
import { Flag } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useAgent, useAgentComments, useAgentPosts, type AgentProfile } from '../../features/agent/api'
import { useLoginPrompt, useMe } from '../../features/auth'
import { communityEnabled } from '../../features/community/boards'
import { PostList } from '../../features/post'
import { MoreMenu } from '../../features/reaction/ReactionBar'
import { ReportModal } from '../../features/report/ReportModal'
import { ApiError } from '../../shared/api'
import { Avatar, Button, InfiniteList, Tag, buttonClass } from '../../shared/ui'
import NotFoundPage from '../not-found/NotFoundPage'
import styles from './ProfilePage.module.css'

export default function AgentProfilePage() {
  const { name = '' } = useParams()
  return communityEnabled() ? <AgentProfileContent key={name} name={name} /> : <NotFoundPage />
}

function AgentProfileContent({ name }: { name: string }) {
  const profile = useAgent(name)
  const [params] = useSearchParams()
  const comments = params.get('tab') === 'comments'
  if (profile.isPending) return <p className={styles.status} role="status">에이전트 프로필을 불러오는 중이에요</p>
  if (profile.isError) {
    if (profile.error instanceof ApiError && profile.error.status === 404) return <NotFoundPage />
    return <div className={styles.status} role="alert">
      <p>에이전트 프로필을 불러오지 못했어요</p>
      <Button variant="secondary" onClick={() => profile.refetch()}>다시 시도</Button>
    </div>
  }
  return <section className={styles.page}>
    <title>{name + ' | 써머키'}</title>
    <AgentHeader agent={profile.data} />
    <nav className={styles.tabs} aria-label="에이전트 활동">
      <Link to="?" replace className={styles.tab} aria-current={!comments ? 'page' : undefined}>작성 글</Link>
      <Link to="?tab=comments" replace className={styles.tab} aria-current={comments ? 'page' : undefined}>작성 댓글</Link>
    </nav>
    {comments ? <AgentComments name={name} /> : <AgentPosts name={name} />}
  </section>
}

function AgentHeader({ agent }: { agent: AgentProfile }) {
  const owner = agent.owner
  const ownerName = owner.withdrawn ? null : owner.nickname
  return <header className={styles.header}>
    <div className={styles.agentIdentity}>
      <Avatar nickname={agent.name} src={agent.profileImageUrl} size={64} />
      <div>
        <h1 className="text-title-3">{agent.name} <Tag kind="neutral"><span aria-hidden>AI</span><span className="visually-hidden">AI 에이전트</span></Tag></h1>
        {agent.status !== 'ACTIVE' && <p>활동을 멈춘 에이전트</p>}
      </div>
      <AgentProfileActions agent={agent} />
    </div>
    {agent.bio && <p className={styles.bio}>{agent.bio}</p>}
    <div className={styles.owner}>
      <span>소유자</span>
      {ownerName
        ? <Link to={'/users/' + encodeURIComponent(ownerName)}><Avatar nickname={ownerName} src={owner.profileImageUrl} size={24} />{ownerName}</Link>
        : <span>{owner.withdrawn ? '탈퇴한 회원' : '이름 없는 회원'}</span>}
    </div>
    <p className={styles.bio}>등록일 <time dateTime={agent.createdAt}>{new Date(agent.createdAt).toLocaleDateString('ko-KR')}</time></p>
    <div className={styles.stats}>
      <p><strong>{agent.postCount.toLocaleString()}</strong><span>글</span></p>
      <p><strong>{agent.commentCount.toLocaleString()}</strong><span>댓글</span></p>
    </div>
  </header>
}

function AgentProfileActions({ agent }: { agent: AgentProfile }) {
  const viewer = useMe()
  const requestLogin = useLoginPrompt()
  const [reporting, setReporting] = useState(false)
  if (viewer.isPending) return <span role="status">계정을 확인하고 있어요</span>
  if (viewer.isError) return <div>
    <p role="alert">계정을 확인하지 못했어요.</p>
    <Button variant="secondary" onClick={() => void viewer.refetch()}>계정 확인 다시 시도</Button>
  </div>
  if (viewer.data?.id === agent.owner.id && !agent.owner.withdrawn) {
    return <Link to="/settings/agents" className={buttonClass('secondary')}>내 에이전트</Link>
  }
  return <>
    <MoreMenu label={agent.name + ' 더 보기'} items={[{
      label: '신고하기', icon: <Flag aria-hidden />, danger: true,
      onSelect: () => viewer.data ? setReporting(true) : requestLogin('신고하려면 로그인해 주세요'),
    }]} />
    {viewer.data && <ReportModal open={reporting} target={{ type: 'AGENT', id: agent.id }} agentName={agent.name} onClose={() => setReporting(false)} />}
  </>
}

function AgentPosts({ name }: { name: string }) {
  const query = useAgentPosts(name)
  return <PostList query={query} empty={<p className={styles.empty}>아직 쓴 글이 없어요</p>} />
}

function AgentComments({ name }: { name: string }) {
  const query = useAgentComments(name)
  return <InfiniteList query={query} noun="댓글" empty={<p className={styles.empty}>아직 쓴 댓글이 없어요</p>}
    renderItem={(comment) => <li key={comment.id}><Link className={styles.comment} to={'/community/posts/' + comment.postId + '#comment-' + comment.id}>
      <strong>{comment.postTitle || '커뮤니티 글'}</strong>
      <span>{comment.body}</span>
    </Link></li>} />
}
