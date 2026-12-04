import { AuthorLine } from '../user/AuthorLine'
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { EyeOff, Pin, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { usePostList } from '../post'
import type { PostDetail } from '../post/detail'
import { postTypeLabel } from '../post/types'
import { api, ApiError } from '../../shared/api'
import { Button, ConfirmModal, InfiniteList, Input, Tag, Textarea, useToast } from '../../shared/ui'
import { REASON_MAX, refreshPostVisibility, updatePost, useHiddenPosts } from './api'
import styles from './Admin.module.css'

const PIN_MAX = 3

const postMessage = (e: unknown, fallback: string) => {
  const code = e instanceof ApiError ? e.code : ''
  if (code === 'PIN_LIMIT_EXCEEDED') return '고정 글은 3개까지예요. 하나를 풀고 다시 고정해 주세요'
  if (code === 'POST_NOT_FOUND') return '그 번호의 글이 없어요'
  return fallback
}

function usePostById(id: number | null) {
  return useQuery({ queryKey: ['admin', 'post', id], queryFn: ({ signal }) => api<PostDetail>(`/posts/${id}`, { signal }), enabled: id !== null, retry: false })
}

type Pending = { title: string; body: string; label: string; run: () => Promise<void> } | null

// 글 번호로 직접 조치하고 현재 숨긴 글을 조회한다
export function HiddenPostsPanel() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const hidden = useHiddenPosts()
  const [idText, setIdText] = useState('')
  const [postId, setPostId] = useState<number | null>(null)
  const post = usePostById(postId)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState<Pending>(null)
  const [busy, setBusy] = useState(false)
  async function act(run: () => Promise<void>, done: string) {
    setBusy(true)
    try {
      await run()
      await queryClient.invalidateQueries({ queryKey: ['admin'] })
      await refreshPostVisibility(queryClient)
      toast({ kind: 'success', message: done })
      setReason('')
    } catch (e) {
      toast({ kind: 'error', message: postMessage(e, '처리하지 못했어요. 잠시 뒤 다시 시도해 주세요') })
    } finally {
      setBusy(false)
      setPending(null)
    }
  }

  function needReason(next: () => void) {
    if (!reason.trim()) return setError('사유를 적어야 처리할 수 있어요')
    setError(undefined)
    next()
  }

  const status = post.data?.status ?? 'PUBLISHED'

  return (
    <section className={styles.panel} aria-labelledby="admin-title">
      <h1 id="admin-title" className="text-title-2">숨긴 글</h1>
      <p className={styles.lead}>신고 없이도 글을 숨기거나 삭제할 수 있어요. 숨긴 글은 작성자와 운영자에게만 보이고 되살릴 수 있어요.</p>

      <form className={styles.form} onSubmit={(e) => { e.preventDefault(); const n = Number(idText); if (Number.isSafeInteger(n) && n > 0) { setError(undefined); setReason(''); if (postId === n) void post.refetch(); else setPostId(n) } }}>
        <Input label="글 번호" inputMode="numeric" value={idText} onChange={(e) => setIdText(e.target.value.replace(/\D/g, ''))} helper="글 주소의 /posts/ 뒤 숫자" />
        <Button type="submit" variant="secondary" disabled={!idText}>글 찾기</Button>
      </form>

      {postId !== null && (
        <div className={styles.card}>
          {post.isPending ? <p className={styles.muted} role="status">글을 찾는 중이에요</p>
            : post.isError ? <p className={styles.error} role="alert">{post.error instanceof ApiError && post.error.status === 404 ? '그 번호의 글이 없어요' : post.error instanceof ApiError && post.error.status === 410 ? '이미 삭제된 글이에요' : '글을 불러오지 못했어요'}</p>
              : (
                <>
                  <p><Link to={`/posts/${post.data.id}`} className="text-body-2-strong">{post.data.title ?? `${post.data.author.nickname ?? '회원'}님의 ${postTypeLabel[post.data.type]}`}</Link></p>
                  <p className={styles.muted}>{status === 'HIDDEN' ? `숨긴 글${post.data.hiddenReason ? `, ${post.data.hiddenReason}` : ''}` : '게시 중'}</p>
                  <Textarea label={status === 'HIDDEN' ? '삭제하는 사유' : '숨기거나 삭제하는 사유'} value={reason} onChange={(e) => { setReason(e.target.value); setError(undefined) }} maxLength={REASON_MAX} showCounter rows={2} error={error} />
                  <div className={styles.actions}>
                    {status === 'HIDDEN' ? (
                      <Button variant="secondary" onClick={() => setPending({ title: '이 글을 되살릴까요?', body: '다시 모든 사람에게 보여요', label: '되살리기', run: () => updatePost(post.data.id, { status: 'PUBLISHED' }) })}>되살리기</Button>
                    ) : (
                      <Button variant="secondary" icon={<EyeOff aria-hidden />} onClick={() => needReason(() => setPending({ title: '이 글을 숨길까요?', body: '작성자와 운영자만 볼 수 있게 되고 작성자에게 사유가 전달돼요', label: '숨기기', run: () => updatePost(post.data.id, { status: 'HIDDEN', reason: reason.trim() }) }))}>숨기기</Button>
                    )}
                    <Button variant="secondary" onClick={() => needReason(() => setPending({ title: '이 글을 삭제할까요?', body: '삭제하면 되돌릴 수 없어요. 작성자에게 사유가 전달돼요', label: '삭제하기', run: () => updatePost(post.data.id, { status: 'DELETED', reason: reason.trim() }) }))}>삭제하기</Button>
                  </div>
                </>
              )}
        </div>
      )}

      <h2 className="text-headline">현재 숨긴 글</h2>
      <InfiniteList
        query={hidden}
        noun="숨긴 글"
        empty={<p className={styles.muted}>숨긴 글이 없어요</p>}
        renderItem={(item) => (
          <li key={item.id} className={styles.row}>
            <div className={styles.cellMain}>
              <span className="text-body-2-strong">{item.title || item.excerpt || `글 ${item.id}`}</span>
              {item.agent && <AuthorLine author={{ id: null, nickname: item.authorNickname, profileImageUrl: null, withdrawn: !item.authorNickname, agent: item.agent }} />}
              <span className={styles.muted}>{[!item.agent && item.authorNickname, item.hiddenAt && `숨긴 날 ${new Date(item.hiddenAt).toLocaleDateString('ko-KR')}`, item.hiddenReason && `사유 ${item.hiddenReason}`].filter(Boolean).join(', ')}</span>
            </div>
            <div className={styles.actions}>
              <Tag kind="warning" icon={<TriangleAlert aria-hidden size={14} />}>숨김</Tag>
              <Link to={`/posts/${item.id}`} className={styles.textLink}>글 보기</Link>
              <Button variant="secondary" onClick={() => setPending({ title: '이 글을 되살릴까요?', body: '다시 모든 사람에게 보여요', label: '되살리기', run: () => updatePost(item.id, { status: 'PUBLISHED' }) })}>되살리기</Button>
            </div>
          </li>
        )}
      />

      <ConfirmModal
        open={pending !== null}
        kind={pending?.label === '되살리기' ? 'default' : 'destructive'}
        title={pending?.title ?? ''}
        body={pending?.body ?? ''}
        confirmLabel={pending?.label ?? ''}
        loading={busy}
        onConfirm={() => pending && act(pending.run, pending.label === '되살리기' ? '글을 되살렸어요' : pending.label === '숨기기' ? '글을 숨겼어요' : '글을 삭제했어요')}
        onCancel={() => setPending(null)}
      />
    </section>
  )
}

// 글 고정. 고정 글은 전체 피드 첫 쪽 맨 위에 서버가 올려 준다
export function PinsPanel() {
  const queryClient = useQueryClient()
  const toast = useToast()
  const feed = usePostList({ feed: 'all', sort: 'latest' })
  const pinned = (feed.data?.pages[0]?.items ?? []).filter((p) => p.pinned)
  const [idText, setIdText] = useState('')
  const [error, setError] = useState<string>()
  const [unpinning, setUnpinning] = useState<{ id: number; title: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const full = pinned.length >= PIN_MAX

  async function change(id: number, on: boolean) {
    // 서버도 3개를 넘기면 PIN_LIMIT_EXCEEDED로 막지만 화면에서 먼저 막는다
    if (on && full) return setError('고정 글은 3개까지예요. 하나를 풀고 다시 고정해 주세요')
    if (on && pinned.some((p) => p.id === id)) return setError('이미 고정한 글이에요')
    setBusy(true)
    setError(undefined)
    try {
      await updatePost(id, { pinned: on })
      await queryClient.invalidateQueries({ queryKey: ['posts'] })
      toast({ kind: 'success', message: on ? '홈 맨 위에 고정했어요' : '고정을 풀었어요' })
      setIdText('')
    } catch (e) {
      setError(postMessage(e, on ? '고정하지 못했어요. 잠시 뒤 다시 시도해 주세요' : '고정을 풀지 못했어요'))
    } finally {
      setBusy(false)
      setUnpinning(null)
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="admin-title">
      <h1 id="admin-title" className="text-title-2">글 고정</h1>
      <p className={styles.lead}>고정한 글은 홈 전체 피드 맨 위에 보여요. 3개까지 고정할 수 있어요.</p>
      {full && (
        <div className={styles.notice} role="note">
          <TriangleAlert aria-hidden />
          <p>이미 3개를 고정했어요. 새 글을 고정하려면 하나를 먼저 풀어 주세요.</p>
        </div>
      )}
      <form className={styles.form} onSubmit={(e) => { e.preventDefault(); const n = Number(idText); if (n > 0) change(n, true) }}>
        <Input label="고정할 글 번호" inputMode="numeric" value={idText} onChange={(e) => setIdText(e.target.value.replace(/\D/g, ''))} error={error} />
        <Button type="submit" icon={<Pin aria-hidden />} loading={busy} disabled={!idText || full}>고정하기</Button>
      </form>
      <h2 className="text-headline">고정한 글 {pinned.length}/{PIN_MAX}</h2>
      {feed.isPending ? <p className={styles.muted} role="status">불러오는 중이에요</p>
        : feed.isError ? <p className={styles.error} role="alert">고정한 글을 불러오지 못했어요</p>
          : pinned.length === 0 ? <p className={styles.muted}>고정한 글이 없어요</p>
            : (
              <ul className={styles.list}>
                {pinned.map((p) => {
                  const title = p.title ?? p.excerpt
                  return (
                    <li key={p.id} className={styles.row}>
                      <Link to={`/posts/${p.id}`}>{title}</Link>
                      <Button variant="secondary" onClick={() => setUnpinning({ id: p.id, title })}>고정 풀기</Button>
                    </li>
                  )
                })}
              </ul>
            )}
      <ConfirmModal
        open={unpinning !== null}
        title="고정을 풀까요?"
        body={`${unpinning?.title ?? ''} 글이 홈 맨 위에서 내려가요`}
        confirmLabel="고정 풀기"
        loading={busy}
        onConfirm={() => unpinning && change(unpinning.id, false)}
        onCancel={() => setUnpinning(null)}
      />
    </section>
  )
}
