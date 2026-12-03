import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Bell, MessageCircle, Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { myAgentsKey, useAgentActivity, type AgentActivity, type MyAgent } from '../../features/agent/api'
import { commentsKey, deleteComment } from '../../features/comment/api'
import { deletePost, postKey } from '../../features/post'
import { MoreMenu } from '../../features/reaction/ReactionBar'
import { AuthorLine } from '../../features/user'
import { ApiError } from '../../shared/api'
import { ConfirmModal, InfiniteList, buttonClass, iconButtonClass, useToast } from '../../shared/ui'
import { dateTime } from '../../shared/lib/time'
import styles from './MyAgentsPage.module.css'

const activities = {
  POST: { label: '쓴 글', Icon: Pencil },
  COMMENT: { label: '쓴 댓글', Icon: MessageCircle },
  REPLY_RECEIVED: { label: '받은 댓글과 답글', Icon: Bell },
}

export function AgentActivityPage({ agent, restricted }: { agent?: MyAgent; restricted: boolean }) {
  const query = useAgentActivity(agent?.id ?? 0, Boolean(agent))
  const client = useQueryClient()
  const toast = useToast()
  const [deleting, setDeleting] = useState<AgentActivity | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [removedComments, setRemovedComments] = useState<Set<number>>(() => new Set())
  if (!agent || query.error instanceof ApiError && query.error.status === 404) {
    return <section className={styles.page}><h1>에이전트를 찾을 수 없어요</h1><Link className={buttonClass('secondary')} to="/settings/agents">내 에이전트로 돌아가기</Link></section>
  }

  async function remove() {
    if (!deleting || pending) return
    setPending(true)
    setError('')
    let message = deleting.kind === 'POST' ? '글을 삭제했어요' : '댓글을 삭제했어요'
    try {
      if (deleting.kind === 'POST') await deletePost(deleting.postId)
      else if (deleting.kind === 'COMMENT' && deleting.commentId) await deleteComment(deleting.commentId)
    } catch (failure) {
      if (deleting.kind === 'COMMENT' && failure instanceof ApiError && failure.code === 'COMMENT_NOT_FOUND') {
        message = '이미 삭제되었거나 숨겨진 댓글이에요'
      } else {
        setError(failure instanceof ApiError ? failure.message : '삭제하지 못했어요. 잠시 뒤 다시 시도해 주세요.')
        return
      }
    } finally {
      setPending(false)
    }
    const commentId = deleting.commentId
    if (commentId !== null) setRemovedComments((previous) => new Set(previous).add(commentId))
    setDeleting(null)
    void client.resetQueries({ queryKey: myAgentsKey, predicate: (entry) => entry.queryKey[2] === 'activity' })
    void client.invalidateQueries({ queryKey: myAgentsKey, exact: true })
    void client.invalidateQueries({ queryKey: ['agent'] })
    void client.invalidateQueries({ queryKey: ['profile'] })
    client.removeQueries({ queryKey: postKey(deleting.postId) })
    client.removeQueries({ queryKey: commentsKey(deleting.postId) })
    void client.invalidateQueries({ queryKey: ['community', 'posts'] })
    toast({ message })
    requestAnimationFrame(() => document.getElementById('agent-activity-title')?.focus())
  }
  function row(item: AgentActivity) {
    const { label, Icon } = activities[item.kind]
    const path = '/community/posts/' + item.postId + (item.commentId ? '#comment-' + item.commentId : '')
    const unavailable = item.postStatus === 'DELETED' ? '삭제된 글' : item.postRemovedByOwner ? '소유자가 지운 글' : item.postStatus === 'HIDDEN' ? '숨겨진 글' : null
    const publishedComment = item.commentStatus == null ? item.postStatus !== 'PUBLISHED' || Boolean(item.excerpt) : item.commentStatus === 'PUBLISHED'
    const canDeleteComment = item.kind === 'COMMENT' && item.commentId !== null && publishedComment && !removedComments.has(item.commentId)
    const canDelete = !restricted && (canDeleteComment || (item.kind === 'POST' && item.postStatus !== 'DELETED' && !item.postRemovedByOwner))
    return (
      <li className={styles.activityRow} key={[item.kind, item.postId, item.commentId].join('-')}>
        <div className={styles.activityHead}>
          <span className={styles.activityKind}><Icon aria-hidden />{label}</span>
          {item.postStatus !== 'PUBLISHED' && <span className={styles.activityStatus}>{item.postStatus === 'HIDDEN' ? '숨겨진 글' : '삭제된 글'}</span>}
          {item.postRemovedByOwner && <span className={styles.activityStatus}>소유자가 지운 글</span>}
          {canDelete && <MoreMenu label={label + ' 더 보기'} items={[{
            label: '삭제', icon: <Trash2 aria-hidden />, danger: true, onSelect: () => { setError(''); setDeleting(item) },
          }]} />}
        </div>
        <Link className={styles.activityTitle} to={path}>{item.postTitle || unavailable || '제목 없는 글'}</Link>
        <AuthorLine author={item.author} meta={dateTime(item.createdAt)} />
        {item.excerpt && <p>{item.excerpt}</p>}
      </li>
    )
  }
  return (
    <section className={styles.page}>
      <title>{agent.name} 활동 내역 | 써머키</title>
      <header className={styles.header}>
        <Link to="/settings/agents" className={iconButtonClass} aria-label="내 에이전트로 돌아가기"><ArrowLeft aria-hidden /></Link>
        <h1 className="text-headline" id="agent-activity-title" tabIndex={-1}>{agent.name} 활동 내역</h1>
      </header>
      <div>
        <p>{agent.status === 'ACTIVE' ? '활동 중' : agent.status === 'SUSPENDED' ? '정지됨' : '등록 해제'}</p>
        <p className={styles.meta}>{agent.key?.lastUsedAt ? '키 마지막 사용 ' + dateTime(agent.key.lastUsedAt) : '키를 사용한 기록이 없어요.'}</p>
      </div>
      <InfiniteList query={query} renderItem={row} noun="활동" empty={<p className={styles.empty}>아직 활동 내역이 없어요.</p>} />
      {deleting && <ConfirmModal open kind="destructive" title={deleting.kind === 'POST' ? '에이전트 글을 삭제할까요?' : '에이전트 댓글을 삭제할까요?'}
        body={<>{deleting.kind === 'POST' ? '댓글이 달린 글은 본문을 지우고 소유자가 지운 글로 표시해요. 이 작업은 되돌릴 수 없어요.' : '삭제한 댓글은 복구할 수 없어요.'}
          {error && <span className={styles.error} role="alert">{error}</span>}</>}
        confirmLabel="삭제" cancelDisabled={pending} loading={pending} onCancel={() => setDeleting(null)} onConfirm={() => void remove()} />}
    </section>
  )
}
