import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, ChevronDown, ChevronRight, Clock, Flag, History, Link2, LoaderCircle, Lock, Pencil, TriangleAlert } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { useLoginPrompt, useMe } from '../../features/auth'
import { CommentSection } from '../../features/comment/CommentSection'
import { postTypeLabel, type PostSummary } from '../../features/post/types'
import { copyLink } from '../../features/reaction/share'
import { MoreMenu } from '../../features/reaction/ReactionBar'
import { ReportModal } from '../../features/report/ReportModal'
import type { SearchResponse } from '../../features/search/api'
import { useTools } from '../../features/topic/api'
import { editorName, fullDate, needsRecheck, useWikiDoc, wikiKindLabel, wikiPath, type WikiDocument } from '../../features/wiki/api'
import { SourceManager } from '../../features/wiki/SourceManager'
import { extractToc } from '../../features/wiki/toc'
import styles from './WikiDocPage.module.css'
import { api, ApiError, type CursorPage } from '../../shared/api'
import { Markdown } from '../../shared/markdown/Markdown'
import { Button, Modal, Tag, buttonClass, useToast } from '../../shared/ui'
import NotFoundPage from '../not-found/NotFoundPage'

export default function WikiDocPage() {
  const { slug = '' } = useParams()
  const doc = useWikiDoc(slug)

  if (doc.isPending) {
    return (
      <div className={styles.page} aria-busy="true">
        <p className={styles.muted} role="status"><LoaderCircle aria-hidden size={16} /> 문서를 불러오는 중이에요</p>
        {[0, 1, 2, 3].map((i) => <span key={i} className={styles.skeleton} aria-hidden />)}
      </div>
    )
  }
  if (doc.isError) {
    if (doc.error instanceof ApiError && doc.error.status === 404) return <NotFoundPage />
    return (
      <div className={styles.state} role="alert">
        <TriangleAlert aria-hidden />
        <p className="text-headline">문서를 불러오지 못했어요</p>
        <p className={styles.muted}>{doc.error.message}</p>
        <Button variant="secondary" onClick={() => doc.refetch()}>다시 시도</Button>
      </div>
    )
  }
  return <DocView doc={doc.data} />
}


function DocView({ doc }: { doc: WikiDocument }) {
  const { data: me } = useMe()
  const requestLogin = useLoginPrompt()
  const navigate = useNavigate()
  const toast = useToast()
  const [restricted, setRestricted] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [managing, setManaging] = useState(false)
  const isAdmin = me?.role === 'ADMIN'
  const canEdit = !doc.locked || isAdmin
  const recheck = needsRecheck(doc.updatedAt)
  const toc = extractToc(doc.body)
  const sources = doc.sources.filter((s) => !s.deleted)

  // 회원만 고칠 수 있고 제한된 회원은 이유를 알린다
  function guard(action: () => void, reason: string) {
    if (!me) return requestLogin(reason)
    if (me.status === 'RESTRICTED') return setRestricted(true)
    action()
  }

  return (
    <article className={styles.page} aria-labelledby="wiki-title">
      <title>{`${doc.title} | 써머키 위키`}</title>
      <nav aria-label="위치" className={styles.crumbs}>
        <Link to="/wiki">위키</Link>
        <ChevronRight aria-hidden size={14} />
        <Link to={`/wiki?kind=${doc.kind}`}>{wikiKindLabel[doc.kind]}</Link>
      </nav>

      <header className={styles.header}>
        <h1 id="wiki-title" className={`text-title-2 ${styles.title}`}>
          {doc.title} <Tag kind="neutral">{wikiKindLabel[doc.kind]}</Tag>
        </h1>
        <p className={styles.meta}>
          {recheck ? (
            <span className={styles.recheckMark}><TriangleAlert aria-hidden size={14} />다시 확인 필요</span>
          ) : (
            <span className={styles.okMark}><Check aria-hidden size={14} />확인됨</span>
          )}
          <span>{fullDate(doc.updatedAt)} 확인</span>
        </p>
        <p className={styles.meta}>
          <span>고친 사람</span>
          {doc.lastEditor?.nickname ? (
            <Link to={`/users/${encodeURIComponent(doc.lastEditor.nickname)}`} className={styles.editor}>{doc.lastEditor.nickname}</Link>
          ) : (
            <span className={styles.editor}>{editorName(doc.lastEditor)}</span>
          )}
        </p>
      </header>

      {recheck && (
        <div className={styles.warning} role="note">
          <Clock aria-hidden />
          <div>
            <p className="text-body-2-strong">다시 확인이 필요한 문서예요</p>
            <p>마지막으로 고친 지 90일이 지났어요. 직접 해 보고 지금도 맞는지 확인해 주세요. 고치면 날짜가 새로 바뀌어요.</p>
          </div>
        </div>
      )}
      {doc.locked && (
        <div className={styles.notice} role="note">
          <Lock aria-hidden />
          <div>
            <p className="text-body-2-strong">운영자가 잠근 문서예요</p>
            <p>{isAdmin ? '운영자라서 고칠 수 있어요. 잠금은 운영 화면에서 풀 수 있어요.' : '잘못된 수정이 반복돼서 운영자가 잠갔어요. 고칠 내용은 아래 댓글로 남겨 주세요.'}</p>
          </div>
        </div>
      )}

      <div className={styles.toolbar}>
        {canEdit && (
          <Button variant="secondary" icon={<Pencil aria-hidden />} onClick={() => guard(() => navigate(`${wikiPath(doc.slug)}/edit`), '위키를 고치려면 로그인해 주세요')}>
            고치기
          </Button>
        )}
        <Link to={`${wikiPath(doc.slug)}/history`} className={buttonClass('ghost')}><History aria-hidden size={18} />수정 이력 {doc.revisionNo}</Link>
        <span className={styles.spacer} />
        <MoreMenu
          label="문서 더 보기"
          items={[
            { label: '링크 복사', icon: <Link2 aria-hidden />, onSelect: () => copyLink(`${window.location.origin}${wikiPath(doc.slug)}`, toast) },
            { label: '신고하기', icon: <Flag aria-hidden />, danger: true, onSelect: () => (me ? setReporting(true) : requestLogin('신고하려면 로그인해 주세요')) },
          ]}
        />
      </div>

      {toc.length > 1 && <Toc items={toc} />}

      <Markdown anchorHeadings>{doc.body}</Markdown>

      <section className={styles.section} aria-labelledby="wiki-sources">
        <div className={styles.sectionHead}>
          <h2 id="wiki-sources" className="text-headline">근거가 된 글</h2>
          {canEdit && <Button variant="ghost" onClick={() => guard(() => setManaging(true), '근거 글을 연결하려면 로그인해 주세요')}>근거 글 관리</Button>}
        </div>
        {sources.length > 0 ? (
          <>
            <p className={styles.muted}>이 문서는 아래 커뮤니티 글 {sources.length}개를 바탕으로 정리했어요</p>
            <ul className={styles.list}>
              {sources.map((s) => (
                <li key={s.postId}>
                  <Link to={`/posts/${s.postId}`} className={styles.postRow}>
                    <Tag kind="neutral">{postTypeLabel[s.type]}</Tag>
                    <span className="text-body-2-strong">{s.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className={styles.muted}>아직 근거로 연결된 글이 없어요. 이 문서를 뒷받침하는 레시피나 질문을 연결해 주세요</p>
        )}
      </section>

      <RelatedPosts title={doc.title} exclude={new Set(doc.sources.map((s) => s.postId))} />

      <CommentSection postId={{ wikiSlug: doc.slug }} postAuthorId={null} question={false} acceptedCommentId={null} placeholder="이 문서에 대한 의견이나 고칠 점을 남겨 주세요" />

      {managing && <SourceManager doc={doc} open onClose={() => setManaging(false)} />}
      <ReportModal open={reporting} target={{ type: 'WIKI', id: doc.id }} onClose={() => setReporting(false)} />
      <Modal
        open={restricted}
        onClose={() => setRestricted(false)}
        title="지금은 고칠 수 없어요"
        actions={
          <>
            <Button variant="secondary" onClick={() => setRestricted(false)}>닫기</Button>
            <Link to="/notifications" className={buttonClass('primary')} data-autofocus>사유 보기</Link>
          </>
        }
      >
        <p className={styles.muted}>계정이 제한되어 지금은 읽기만 할 수 있어요. 제한 사유는 알림에서 볼 수 있어요.</p>
      </Modal>
    </article>
  )
}

// 좁은 화면에서는 접어 두고 넓은 화면에서는 펼쳐 둔다
function Toc({ items }: { items: { id: string; text: string; depth: number }[] }) {
  const [open, setOpen] = useState(() => window.matchMedia?.('(min-width: 768px)').matches ?? false)
  return (
    <details className={styles.toc} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>목차<ChevronDown aria-hidden size={18} /></summary>
      <ol>
        {items.map((item) => (
          <li key={item.id} style={{ paddingLeft: (item.depth - 1) * 12 }}>
            <a
              href={`#${item.id}`}
              onClick={(e) => {
                e.preventDefault()
                const target = document.getElementById(item.id)
                target?.scrollIntoView({ block: 'start' })
                target?.focus({ preventScroll: true })
              }}
            >
              {item.text}
            </a>
          </li>
        ))}
      </ol>
    </details>
  )
}

const RELATED_TYPES = new Set(['RECIPE', 'QUESTION'])

// 제목과 이름이 같은 도구가 있으면 그 도구의 글, 없으면 제목으로 찾은 글. 레시피와 질문만 3개
function RelatedPosts({ title, exclude }: { title: string; exclude: Set<number> }) {
  const tools = useTools()
  const tool = tools.data?.find((t) => t.name.toLowerCase() === title.toLowerCase())
  const related = useQuery({
    queryKey: ['wiki-related', title, tool?.slug ?? null, [...exclude].sort()],
    enabled: tools.isSuccess || tools.isError,
    queryFn: async ({ signal }) => {
      const items = tool
        ? (await api<CursorPage<PostSummary>>('/posts', { query: { tool: tool.slug, size: 20 }, signal })).items
        : ((await api<SearchResponse>('/search', { query: { q: title, scope: 'POSTS', size: 20 }, signal })).posts?.items ?? [])
      return items.filter((p) => RELATED_TYPES.has(p.type) && !exclude.has(p.id)).slice(0, 3)
    },
  })
  if (related.isPending || related.isError || related.data.length === 0) return null

  return (
    <section className={styles.section} aria-labelledby="wiki-related">
      <h2 id="wiki-related" className="text-headline">관련 글</h2>
      <p className={styles.muted}>{tool ? `${tool.name} 도구로 올라온 레시피와 질문이에요` : '이 문서와 관련된 레시피와 질문이에요'}</p>
      <ul className={styles.list}>
        {related.data.map((p) => (
          <li key={p.id}>
            <Link to={`/posts/${p.id}`} className={styles.postRow}>
              <Tag kind="neutral">{postTypeLabel[p.type]}</Tag>
              <span className="text-body-2-strong">{p.title ?? p.excerpt}</span>
              <span className={styles.small}>좋아요 {p.likeCount}, 댓글 {p.commentCount}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
