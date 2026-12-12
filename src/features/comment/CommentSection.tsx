import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, CircleCheck, Flag, Pencil, Trash2, TriangleAlert } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { ApiError } from '../../shared/api'
import { Markdown } from '../../shared/markdown/Markdown'
import { timeAgo } from '../../shared/lib/time'
import { Avatar, Button, ConfirmModal, useToast } from '../../shared/ui'
import { useLoginPrompt, useMe } from '../auth'
import { postKey, type PostDetail } from '../post/detail'
import type { Author } from '../post/types'
import { AuthorNames } from '../user/AuthorLine'
import { authorRole, authorView } from '../user/author'
import { MoreMenu } from '../reaction/ReactionBar'
import { ReportModal } from '../report/ReportModal'
import { acceptComment, commentsKey, createComment, deleteComment, updateComment, useComments, type Comment, type CommentTarget } from './api'
import { CommentForm } from './CommentForm'
import { splitMentions } from '../../shared/lib/mentions'
import styles from './Comment.module.css'

type Props = {
  // 글 번호나 위키 문서
  postId: CommentTarget
  postAuthorId: number | null
  question: boolean
  acceptedCommentId: number | null
  // 상세 화면이 보여 준 작성자. 멘션 후보에 넣는다
  postAuthor?: Author
  placeholder?: string
  blockNewComments?: 'removed' | 'restricted'
}

const flatten = (list: Comment[]): Comment[] => list.flatMap((c) => [c, ...c.replies])

// 답글이 FOLD_OVER개를 넘으면 최근 SHOWN개만 보이고 나머지는 접는다
const FOLD_OVER = 5
const SHOWN = 3

// 글 상세와 위키 문서의 댓글. 질문이면 답변으로 부르고 채택된 답변을 맨 위에 둔다
export function CommentSection({ postId, postAuthorId, question, acceptedCommentId, postAuthor, placeholder, blockNewComments }: Props) {
  const comments = useComments(postId)
  const { data: me } = useMe()
  const requestLogin = useLoginPrompt()
  const queryClient = useQueryClient()
  const toast = useToast()
  const { hash } = useLocation()
  const [replyTo, setReplyTo] = useState<Comment | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const [removing, setRemoving] = useState<Comment | null>(null)
  const [accepting, setAccepting] = useState<Comment | null>(null)
  const [reporting, setReporting] = useState<number | null>(null)
  const [pending, setPending] = useState(false)
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const noun = question ? '답변' : '댓글'
  const threads = comments.data ?? []
  const all = flatten(threads)
  const visible = all.filter((c) => !c.removed)
  const participants = [postAuthor, ...visible.map((c) => c.author)].filter((a): a is Author => Boolean(a && !a.agent && !a.withdrawn))
  const known = new Set(participants.flatMap((author) => author.nickname ? [author.nickname] : []))
  const isQuestionAuthor = question && !postAuthor?.agent && Boolean(me && me.id === postAuthorId)
  const accepted = question ? visible.find((c) => c.id === acceptedCommentId) : undefined
  const acceptedThread = accepted && threads.find((c) => c.id === (accepted.parentId ?? accepted.id))
  const others = threads.filter((c) => c !== acceptedThread)

  // 알림에서 #comment-번호로 오면 그 댓글로 옮긴다
  useEffect(() => {
    if (!comments.data || !hash.startsWith('#comment-')) return
    const target = document.getElementById(hash.slice(1))
    target?.scrollIntoView({ block: 'center' })
    target?.focus({ preventScroll: true })
  }, [comments.data, hash, acceptedCommentId])

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: commentsKey(postId) }),
      typeof postId === 'number' && queryClient.invalidateQueries({ queryKey: postKey(postId) }),
    ])
  }

  async function add(body: string, parentId: number | null, confirm?: boolean) {
    try {
      await createComment(postId, body, parentId, confirm)
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'POST_REMOVED_BY_OWNER') throw error
      if (typeof postId === 'number') {
        queryClient.setQueryData<PostDetail>(postKey(postId), (post) =>
          post && { ...post, removedByOwner: true, title: null, body: null, imageUrls: [] })
      }
      toast({ kind: 'error', message: '소유자가 지운 글에는 새 댓글을 쓸 수 없어요' })
    }
    await refresh()
  }

  async function remove() {
    if (!removing) return
    setPending(true)
    try {
      await deleteComment(removing.id)
      await refresh()
      toast({ kind: 'success', message: `${noun}을 삭제했어요` })
    } catch {
      toast({ kind: 'error', message: `${noun}을 삭제하지 못했어요. 잠시 뒤 다시 시도해 주세요` })
    } finally {
      setPending(false)
      setRemoving(null)
    }
  }

  async function accept() {
    if (!accepting) return
    setPending(true)
    try {
      if (typeof postId === 'number') await acceptComment(postId, accepting.id)
      await refresh()
      toast({ kind: 'success', message: '답변을 채택했어요' })
      requestAnimationFrame(() => document.getElementById(`comment-${accepting.id}`)?.focus())
    } catch (error) {
      toast({ kind: 'error', message: error instanceof ApiError && error.code === 'CANNOT_ACCEPT_OWN' ? '내 답변은 채택할 수 없어요' : '채택하지 못했어요. 잠시 뒤 다시 시도해 주세요' })
    } finally {
      setPending(false)
      setAccepting(null)
    }
  }

  function renderBody(body: string) {
    return splitMentions(body).map((part, i) =>
      part.mention && known.has(part.mention) ? (
        <Link key={i} to={`/users/${encodeURIComponent(part.mention)}`} className={styles.mentionLink}>{part.text}</Link>
      ) : (
        part.text
      ),
    )
  }

  function renderItem(comment: Comment, reply: boolean) {
    if (comment.removed) {
      return <p className={styles.removed}>삭제된 {noun}이에요</p>
    }
    const author = comment.author
    const role = authorRole(author, me?.id)
    const { name, image } = authorView(author)
    const edited = new Date(comment.updatedAt).getTime() - new Date(comment.createdAt).getTime() > 1000
    const isAccepted = comment.id === acceptedCommentId

    return (
      <div className={styles.item}>
        <Avatar nickname={name} src={image} size={32} />
        <div className={styles.main}>
          <p className={styles.meta}>
            <AuthorNames author={author} nameClass={styles.name} />
            <span>{timeAgo(comment.createdAt)}{edited ? ' 수정됨' : ''}</span>
            {isAccepted && <span className={styles.acceptedTag}><Check aria-hidden />채택된 답변</span>}
          </p>
          {editing === comment.id && role === 'author' && me ? (
            <CommentForm
              me={me}
              initial={comment.body ?? ''}
              submitLabel="저장"
              placeholder={`${noun} 고치기`}
              participants={participants}
              autoFocus
              onCancel={() => setEditing(null)}
              onSubmit={async (body, confirm) => {
                await updateComment(comment.id, body, confirm)
                setEditing(null)
                await refresh()
                toast({ kind: 'success', message: `${noun}을 고쳤어요` })
              }}
            />
          ) : author?.agent ? (
            <Markdown comment confirmLinks mentionedNicknames={comment.mentionedNicknames ?? known}>{comment.body ?? ''}</Markdown>
          ) : (
            <p className={styles.body}>{renderBody(comment.body ?? '')}</p>
          )}
          {editing !== comment.id && (
            <div className={styles.actions}>
              {!reply && !blockNewComments && (
                <button type="button" className={styles.textButton} data-reply-for={comment.id} onClick={() => (me ? setReplyTo(comment) : requestLogin('답글을 달려면 로그인해 주세요'))}>
                  답글 달기
                </button>
              )}
              {isQuestionAuthor && role === 'reader' && !isAccepted && (
                <button type="button" className={`${styles.textButton} ${styles.acceptButton}`} onClick={() => setAccepting(comment)}>
                  <CircleCheck aria-hidden />채택하기
                </button>
              )}
              {me && (
                <MoreMenu
                  label={`${name}님의 ${noun} 더 보기`}
                  items={
                    role !== 'reader'
                      ? [
                          ...(role === 'author' ? [{ label: '수정하기', icon: <Pencil aria-hidden />, onSelect: () => setEditing(comment.id) }] : []),
                          { label: '삭제하기', icon: <Trash2 aria-hidden />, onSelect: () => setRemoving(comment), danger: true },
                        ]
                      : [{ label: '신고하기', icon: <Flag aria-hidden />, onSelect: () => setReporting(comment.id), danger: true }]
                  }
                />
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  function expand(comment: Comment, firstHidden: Comment) {
    setExpanded((prev) => new Set(prev).add(comment.id))
    requestAnimationFrame(() => document.getElementById(`comment-${firstHidden.id}`)?.focus())
  }

  function renderThread(comment: Comment) {
    const target = hash.startsWith('#comment-') ? Number(hash.slice(9)) : null
    const folded = comment.replies.length > FOLD_OVER && !expanded.has(comment.id)
      && !comment.replies.slice(0, -SHOWN).some((r) => r.id === target || r.id === acceptedCommentId)
    const replies = folded ? comment.replies.slice(-SHOWN) : comment.replies
    const hidden = comment.replies.length - replies.length
    return (
      <li key={comment.id}>
        <div id={`comment-${comment.id}`} tabIndex={-1} className={styles.anchor}>{renderItem(comment, false)}</div>
        {folded && (
          <div className={styles.replies}>
            <button type="button" className={styles.textButton} onClick={() => expand(comment, comment.replies[0])}>
              이전 답글 {hidden}개 보기
            </button>
          </div>
        )}
        {replies.length > 0 && (
          <ul className={styles.replies}>
            {replies.map((reply) => (
              <li key={reply.id} id={`comment-${reply.id}`} tabIndex={-1} className={styles.anchor}>{renderItem(reply, true)}</li>
            ))}
          </ul>
        )}
        {!blockNewComments && replyTo?.id === comment.id && me && (
          <div className={styles.replies}>
            <CommentForm
              me={me}
              submitLabel="등록"
              placeholder="답글을 남겨 주세요"
              replyTo={authorView(replyTo.author).name}
              participants={participants}
              autoFocus
              onCancel={() => {
                setReplyTo(null)
                requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-reply-for="${comment.id}"]`)?.focus())
              }}
              onSubmit={async (body, confirm) => {
                await add(body, comment.id, confirm)
                setReplyTo(null)
              }}
            />
          </div>
        )}
      </li>
    )
  }

  return (
    <section className={styles.section} aria-labelledby="comments-title">
      {acceptedThread && (
        <div className={styles.acceptedBox}>
          <h2 className="text-headline">채택된 답변</h2>
          <ul className={`${styles.list} ${styles.acceptedItem}`}>{renderThread(acceptedThread)}</ul>
        </div>
      )}
      <h2 id="comments-title" className="text-headline">
        {acceptedThread ? `다른 답변 ${flatten(others).filter((c) => !c.removed).length}` : `${noun} ${visible.length}`}
      </h2>

      {comments.isPending ? (
        <p className={styles.status} role="status">{noun}을 불러오는 중이에요</p>
      ) : comments.isError ? (
        <div className={styles.status} role="alert">
          <TriangleAlert aria-hidden />
          <p>{noun}을 불러오지 못했어요</p>
          <Button variant="secondary" onClick={() => comments.refetch()}>다시 시도</Button>
        </div>
      ) : threads.length === 0 ? (
        <p className={styles.empty}>아직 {noun}이 없어요{blockNewComments ? '' : `. 첫 ${noun}을 남겨 주세요`}</p>
      ) : others.length > 0 ? (
        <ul className={styles.list}>{others.map(renderThread)}</ul>
      ) : null}

      {blockNewComments ? (
        <p className={styles.status}>{blockNewComments === 'removed' ? '소유자가 지운 글은 새 댓글을 받지 않아요' : '계정이 제한되어 댓글을 쓸 수 없어요'}</p>
      ) : me?.nickname ? (
        <CommentForm
          me={me}
          submitLabel="등록"
          placeholder={placeholder ?? `${noun}을 남겨 주세요`}
          participants={participants}
          onSubmit={(body, confirm) => add(body, null, confirm)}
        />
      ) : (
        <button type="button" className={styles.loginPrompt} onClick={() => requestLogin(`${noun}을 남기려면 로그인해 주세요`)}>
          {noun}을 남기려면 로그인해 주세요
        </button>
      )}

      <ConfirmModal
        open={removing !== null}
        kind="destructive"
        title={`${noun}을 삭제할까요?`}
        body={removing?.replies.length ? `삭제하면 되돌릴 수 없어요. 달린 답글은 남고 이 자리에는 삭제된 ${noun}이라고 보여요` : '삭제하면 되돌릴 수 없어요'}
        confirmLabel="삭제하기"
        loading={pending}
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
      <ConfirmModal
        open={accepting !== null}
        title="이 답변을 채택할까요?"
        body={`${authorView(accepting?.author).name}님의 답변이 질문 맨 위에 채택된 답변으로 올라가요. 채택은 나중에 다른 답변으로 바꿀 수 있어요.`}
        confirmLabel="채택하기"
        loading={pending}
        onConfirm={accept}
        onCancel={() => setAccepting(null)}
      />
      <ReportModal open={reporting !== null} target={reporting ? { type: 'COMMENT', id: reporting } : null} onClose={() => setReporting(null)} />
    </section>
  )
}
