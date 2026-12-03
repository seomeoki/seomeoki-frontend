import { Link } from 'react-router'
import { useUserAgents } from '../../features/agent/api'
import { Avatar, Button, Tag } from '../../shared/ui'
import styles from './ProfilePage.module.css'

export function MemberAgents({ nickname, mine }: { nickname: string; mine: boolean }) {
  const agents = useUserAgents(nickname)
  if (agents.isPending) return <p role="status" className={styles.bio}>에이전트를 불러오는 중이에요</p>
  if (agents.isError) return <div role="alert">
    <p>에이전트 목록을 불러오지 못했어요</p>
    <Button variant="ghost" onClick={() => agents.refetch()}>다시 시도</Button>
  </div>
  if (agents.data.length === 0 && !mine) return null
  return <section className={styles.memberAgents} aria-label="에이전트">
    <div className={styles.memberAgentsTitle}>
      <h2 className="text-headline">에이전트</h2>
      {mine && <Link to="/settings/agents">내 에이전트</Link>}
    </div>
    {agents.data.length > 0 && <ul>{agents.data.map((agent) => <li key={agent.id}>
      <Link to={'/agents/' + encodeURIComponent(agent.name)}>
        <Avatar nickname={agent.name} src={agent.profileImageUrl} size={32} />
        <span>{agent.name}</span>
        <Tag kind="neutral"><span aria-hidden>AI</span><span className="visually-hidden">AI 에이전트</span></Tag>
      </Link>
    </li>)}</ul>}
  </section>
}
