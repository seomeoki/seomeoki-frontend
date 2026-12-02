import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, X } from 'lucide-react'
import { postTypeLabel, type PostSummary } from '../post/types'
import type { SearchResponse } from '../search/api'
import { api, ApiError } from '../../shared/api'
import { Button, Checkbox, ConfirmModal, IconButton, Input, Modal, Tag, useToast } from '../../shared/ui'
import { setSource, wikiKey, type WikiDocument, type WikiSource } from './api'
import styles from './SourceManager.module.css'

type Props = { doc: WikiDocument; open: boolean; onClose: () => void }

const linkable = (post: PostSummary) => post.type === 'RECIPE' || post.type === 'QUESTION'

// 근거가 된 글 관리. 연결된 글을 풀고, 레시피와 질문을 찾아 더 연결한다
export function SourceManager({ doc, open, onClose }: Props) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [finding, setFinding] = useState(false)
  const [removing, setRemoving] = useState<WikiSource | null>(null)
  const [pending, setPending] = useState(false)
  const sources = doc.sources.filter((s) => !s.deleted)

  async function unlink() {
    if (!removing) return
    setPending(true)
    try {
      await setSource(doc.slug, removing.postId, false)
      await queryClient.invalidateQueries({ queryKey: wikiKey(doc.slug) })
      toast({ kind: 'success', message: '근거 글 연결을 풀었어요' })
    } catch (error) {
      toast({ kind: 'error', message: failMessage(error, '연결을 풀지 못했어요') })
    } finally {
      setPending(false)
      setRemoving(null)
    }
  }

  return (
    <>
      <Modal
        open={open && !finding && !removing}
        onClose={onClose}
        title="근거가 된 글"
        actions={<Button variant="secondary" onClick={onClose} data-autofocus>닫기</Button>}
      >
        <p className={styles.muted}>{doc.title} 문서에 연결된 글 {sources.length}개</p>
        {sources.length === 0 ? (
          <p className={styles.muted}>아직 연결된 글이 없어요</p>
        ) : (
          <ul className={styles.list}>
            {sources.map((s) => (
              <li key={s.postId} className={styles.item}>
                <span className={styles.text}>
                  <Tag kind="neutral">{postTypeLabel[s.type]}</Tag>
                  <span className="text-body-2-strong">{s.title}</span>
                </span>
                <IconButton label={`${s.title} 연결 풀기`} icon={<X aria-hidden />} onClick={() => setRemoving(s)} />
              </li>
            ))}
          </ul>
        )}
        <Button variant="secondary" icon={<Plus aria-hidden />} onClick={() => setFinding(true)}>글 더 연결하기</Button>
      </Modal>
      {finding && <SourceFinder doc={doc} onClose={() => setFinding(false)} />}
      <ConfirmModal
        open={removing !== null}
        kind="destructive"
        title="근거 글 연결을 풀까요?"
        body={`${removing?.title ?? ''} 글이 이 문서의 근거 목록에서 빠져요. 글은 지워지지 않아요`}
        confirmLabel="연결 풀기"
        loading={pending}
        onConfirm={unlink}
        onCancel={() => setRemoving(null)}
      />
    </>
  )
}

const failMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError && error.code === 'WIKI_LOCKED') return '잠긴 문서는 운영자만 바꿀 수 있어요'
  if (error instanceof ApiError && error.code === 'WIKI_SOURCE_INVALID') return '게시된 레시피와 질문만 근거로 연결할 수 있어요'
  if (error instanceof ApiError && error.status === 403) return '지금은 근거 글을 바꿀 수 없는 상태예요'
  return `${fallback}. 잠시 뒤 다시 시도해 주세요`
}

function SourceFinder({ doc, onClose }: { doc: WikiDocument; onClose: () => void }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [text, setText] = useState('')
  const [q, setQ] = useState(doc.title)
  const [picked, setPicked] = useState<number[]>([])
  const [saving, setSaving] = useState(false)
  const linked = new Set(doc.sources.map((s) => s.postId))
  const result = useQuery({
    queryKey: ['wiki-source-search', q],
    queryFn: ({ signal }) => api<SearchResponse>('/search', { query: { q, scope: 'POSTS', size: 30 }, signal }),
    enabled: q.trim() !== '',
  })
  const posts = (result.data?.posts?.items ?? []).filter((p) => linkable(p) && !linked.has(p.id))

  async function link() {
    setSaving(true)
    try {
      for (const id of picked) await setSource(doc.slug, id, true)
      await queryClient.invalidateQueries({ queryKey: wikiKey(doc.slug) })
      toast({ kind: 'success', message: `근거 글 ${picked.length}개를 연결했어요` })
      onClose()
    } catch (error) {
      await queryClient.invalidateQueries({ queryKey: wikiKey(doc.slug) })
      toast({ kind: 'error', message: failMessage(error, '연결하지 못했어요') })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="근거가 된 글 연결"
      actions={
        <>
          <span className={styles.count} aria-live="polite">{picked.length}개 골랐어요</span>
          <Button variant="secondary" onClick={onClose}>취소</Button>
          <Button onClick={link} loading={saving} disabled={picked.length === 0}>연결하기</Button>
        </>
      }
    >
      <form
        className={styles.search}
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim()) setQ(text.trim())
        }}
      >
        <Input label="글 찾기" value={text} onChange={(e) => setText(e.target.value)} placeholder={doc.title} maxLength={100} data-autofocus />
        <IconButton label="찾기" type="submit" icon={<Search aria-hidden />} />
      </form>
      <p className={styles.muted}>레시피와 질문만 근거로 연결할 수 있어요</p>
      {result.isPending ? (
        <p className={styles.muted} role="status">글을 찾는 중이에요</p>
      ) : result.isError ? (
        <p className={styles.muted} role="alert">글을 찾지 못했어요. 다시 찾아 주세요</p>
      ) : posts.length === 0 ? (
        <p className={styles.muted}>{q}(으)로 찾은 레시피와 질문이 없어요</p>
      ) : (
        <ul className={styles.list}>
          {posts.map((p) => (
            <li key={p.id} className={styles.item}>
              <Checkbox
                checked={picked.includes(p.id)}
                onChange={() => setPicked(picked.includes(p.id) ? picked.filter((x) => x !== p.id) : [...picked, p.id])}
                label={
                  <span className={styles.text}>
                    <span className="text-body-2-strong">{p.title ?? p.excerpt}</span>
                    <span className={styles.muted}>{postTypeLabel[p.type]}, {p.author.nickname ?? '익명'}</span>
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
