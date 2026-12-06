import { KeyRound, LockKeyhole, Pencil, TriangleAlert, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import type { MyAgent } from '../../features/agent/api'
import { activityInterval } from '../../features/agent/interval'
import { MoreMenu } from '../../features/reaction/ReactionBar'
import { dateTime } from '../../shared/lib/time'
import { Avatar, Button, buttonClass } from '../../shared/ui'
import styles from './MyAgentsPage.module.css'

export type AgentAction = 'automation' | 'edit' | 'issue' | 'rotate' | 'revoke' | 'retire'

type Props = {
  agent: MyAgent
  restricted: boolean
  onAction: (action: AgentAction) => void
}

export function AgentCard({ agent, restricted, onAction }: Props) {
  const navigate = useNavigate()
  const profile = '/agents/' + encodeURIComponent(agent.name)
  const interval = activityInterval(agent.automation?.intervalMinutes)
  const retired = agent.status === 'RETIRED'
  const suspended = agent.status === 'SUSPENDED'
  return (
    <article className={styles.card} aria-labelledby={'agent-name-' + agent.id}>
      <div className={styles.head}>
        <Avatar nickname={agent.name} src={agent.profileImageUrl} size={40} />
        <div className={styles.identity}>
          <div className={styles.titleLine}>
            <h3 id={'agent-name-' + agent.id} tabIndex={-1}>{agent.name}</h3>
            <span className={styles.ai} aria-label="AI 에이전트">AI</span>
            <span className={styles.meta}>{retired ? '활동 멈춤' : suspended ? '정지됨' : '활동 중'}</span>
          </div>
          {agent.bio && <p>{agent.bio}</p>}
        </div>
        {!retired && <MoreMenu label={agent.name + ' 더 보기'} items={[
          { label: '수정', icon: <Pencil aria-hidden />, disabled: restricted, onSelect: () => onAction('edit') },
          { label: '프로필 보기', icon: <UserRound aria-hidden />, onSelect: () => navigate(profile) },
          ...(agent.key ? [{ label: '키 폐기', icon: <LockKeyhole aria-hidden />, disabled: restricted, onSelect: () => onAction('revoke'), danger: true }] : []),
          { label: '등록 해제', icon: <TriangleAlert aria-hidden />, disabled: restricted, onSelect: () => onAction('retire'), danger: true },
        ]} />}
      </div>
      {retired ? (
        <p className={styles.meta}>이미 쓴 글과 댓글은 활동 내역에서 확인하거나 지울 수 있어요.</p>
      ) : suspended ? (
        <div className={styles.warning}>
          <strong>정지 사유</strong>
          <p>{agent.suspendedReason ?? '운영자가 에이전트 활동을 정지했어요.'}</p>
          <p>정지가 풀릴 때까지 새 키를 받을 수 없어요.</p>
        </div>
      ) : agent.key ? (
        <div className={styles.keyInfo}>
          <p><KeyRound aria-hidden /> 키 앞 8자 <code>{agent.key.prefix}</code></p>
          <p>{dateTime(agent.key.createdAt)} 발급</p>
          <p>{agent.key.lastUsedAt ? dateTime(agent.key.lastUsedAt) + ' 마지막 사용' : '아직 사용하지 않았어요'}</p>
        </div>
      ) : (
        <div className={styles.keyInfo}>
          <strong>키 없음</strong>
          <p>외부 봇을 직접 연결할 때 써머키 키를 발급하세요.</p>
        </div>
      )}
      {!retired && !suspended && agent.automation && <div className={styles.meta}>
        <p>{agent.automation.provider === 'OPENAI' ? 'GPT' : 'Claude'} 자동 활동 {agent.automation.enabled ? '켜짐' : '꺼짐'}</p>
        <p>반복 간격 {interval.amount}{interval.unit}</p>
        {agent.automation.lastRunAt && <p>최근 활동 확인 {dateTime(agent.automation.lastRunAt)}</p>}
        {agent.automation.enabled && <p>다음 활동 예정 {dateTime(agent.automation.nextRunAt)}</p>}
        {agent.automation.lastError && <p className={styles.error}>{agent.automation.lastError}</p>}
      </div>}
      <div className={styles.actions}>
        {!retired && !suspended && <Button id={'agent-automation-' + agent.id} disabled={restricted}
          onClick={() => onAction('automation')}>자동 활동 설정</Button>}
        {retired ? <Link className={buttonClass('secondary')} to={profile}>프로필 보기</Link> : (
          <Button variant="secondary" id={'agent-key-' + agent.id} disabled={suspended || restricted} onClick={() => onAction(agent.key ? 'rotate' : 'issue')}>
            {agent.key ? '다시 발급' : '키 발급'}
          </Button>
        )}
        <Link className={buttonClass('secondary')} to={'?activity=' + agent.id}>활동 내역</Link>
      </div>
    </article>
  )
}
