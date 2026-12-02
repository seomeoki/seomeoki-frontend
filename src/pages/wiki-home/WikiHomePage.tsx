import { useState } from 'react'
import { ArrowLeft, ChevronRight, Plus, TriangleAlert } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useLoginPrompt, useMe } from '../../features/auth'
import { WIKI_KINDS, editorName, useWikiList, useWikiRecent, wikiKindLabel, type WikiKind } from '../../features/wiki/api'
import { WikiRow } from '../../features/wiki/WikiRow'
import styles from '../../features/wiki/Wiki.module.css'
import { timeAgo } from '../../shared/lib/time'
import { Button, InfiniteList, iconButtonClass } from '../../shared/ui'

const recentMeta = (r: { editor: Parameters<typeof editorName>[0]; createdAt: string; summary: string | null }) =>
  `${editorName(r.editor)}님이 ${timeAgo(r.createdAt)} 고침${r.summary ? `, ${r.summary}` : ''}`

export default function WikiHomePage() {
  const [params] = useSearchParams()
  const kind = params.get('kind') as WikiKind | null
  if (kind && WIKI_KINDS.includes(kind)) return <KindList kind={kind} />
  if (params.get('view') === 'recent') return <RecentList />
  return <Home />
}

function NewDocButton() {
  const { data: me, isPending, isError, refetch } = useMe()
  const navigate = useNavigate()
  const requestLogin = useLoginPrompt()
  const [retrying, setRetrying] = useState(false)
  const failed = isError && me === undefined
  const pending = isPending || retrying

  async function activate() {
    if (pending) return
    if (failed) {
      setRetrying(true)
      try { await refetch() } finally { setRetrying(false) }
    } else if (me) {
      navigate('/wiki/new')
    } else {
      requestLogin('위키 문서를 쓰려면 로그인해 주세요')
    }
  }

  return (
    <>
      <p role="status" className={pending || failed ? styles.muted : styles.srOnly}>
        {pending ? '로그인 상태를 확인하고 있어요' : failed ? '로그인 상태를 확인하지 못했어요' : '새 문서 쓰기를 사용할 수 있어요'}
      </p>
      <Button variant="secondary" loading={isPending && !retrying} aria-disabled={pending || undefined} icon={!failed && !retrying ? <Plus aria-hidden /> : undefined} onClick={activate}>
        {failed || retrying ? '다시 확인' : '새 문서 쓰기'}
      </Button>
    </>
  )
}

function Home() {
  const recent = useWikiRecent(3)
  return (
    <section className={styles.page}>
      <title>위키 | 써머키</title>
      <h1 className="text-title-2">위키</h1>
      <p className={styles.lead}>커뮤니티 글과 써봤어요 후기에서 확인된 내용을 모아 두는 곳이에요. 회원이면 누구나 고칠 수 있어요.</p>
      <div><NewDocButton /></div>

      <section className={styles.section} aria-labelledby="wiki-recent">
        <h2 id="wiki-recent" className="text-headline">최근 수정</h2>
        <Preview query={recent} noun="최근 수정" render={(r) => <WikiRow key={r.id} slug={r.slug} title={r.title} meta={recentMeta(r)} />} />
        {recent.data?.pages[0]?.nextCursor && <Link to="/wiki?view=recent" className={styles.moreLink}><ChevronRight aria-hidden />최근 수정 모두 보기</Link>}
      </section>

      {WIKI_KINDS.map((k) => <KindPreview key={k} kind={k} />)}
    </section>
  )
}

function KindPreview({ kind }: { kind: WikiKind }) {
  const list = useWikiList(kind, 2)
  const id = `wiki-kind-${kind}`
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className="text-headline">{wikiKindLabel[kind]}</h2>
      <Preview
        query={list}
        noun={`${wikiKindLabel[kind]} 문서`}
        render={(doc) => <WikiRow key={doc.id} slug={doc.slug} title={doc.title} kind={doc.kind} meta={`${doc.revisionNo}판, ${timeAgo(doc.updatedAt)} 고침`} />}
      />
      {list.data?.pages[0]?.nextCursor && (
        <Link to={`/wiki?kind=${kind}`} className={styles.moreLink}><ChevronRight aria-hidden />{wikiKindLabel[kind]} 문서 모두 보기</Link>
      )}
    </section>
  )
}

type PreviewQuery<T> = { data?: { pages: { items: T[] }[] }; isPending: boolean; isError: boolean; refetch: () => unknown }

// 홈의 짧은 목록. 첫 쪽만 보여 준다
function Preview<T>({ query, noun, render }: { query: PreviewQuery<T>; noun: string; render: (item: T) => React.ReactNode }) {
  if (query.isPending) return <div aria-busy="true"><span className={styles.srOnly} role="status">{noun}을 불러오는 중이에요</span><div className={styles.skeleton} aria-hidden /></div>
  if (query.isError) {
    return (
      <div className={styles.state} role="alert">
        <p className={styles.muted}><TriangleAlert aria-hidden size={16} /> {noun}을 불러오지 못했어요</p>
        <Button variant="secondary" onClick={() => query.refetch()}>다시 시도</Button>
      </div>
    )
  }
  const items = query.data?.pages[0]?.items ?? []
  if (items.length === 0) return <p className={styles.muted}>아직 문서가 없어요. 첫 문서를 써 주세요</p>
  return <ul className={styles.list}>{items.map(render)}</ul>
}

function ListHeader({ title }: { title: string }) {
  return (
    <header className={styles.sectionHead}>
      <Link to="/wiki" className={iconButtonClass} aria-label="위키 홈으로 돌아가기"><ArrowLeft aria-hidden /></Link>
      <h1 className="text-title-2">{title}</h1>
    </header>
  )
}

function KindList({ kind }: { kind: WikiKind }) {
  const list = useWikiList(kind)
  return (
    <section className={styles.page}>
      <title>{`${wikiKindLabel[kind]} 문서 | 써머키`}</title>
      <ListHeader title={`${wikiKindLabel[kind]} 문서`} />
      <InfiniteList
        query={list}
        noun="문서"
        empty={<div className={styles.state}><p className={styles.muted}>아직 {wikiKindLabel[kind]} 문서가 없어요</p><NewDocButton /></div>}
        renderItem={(doc) => <WikiRow key={doc.id} slug={doc.slug} title={doc.title} kind={doc.kind} meta={`${doc.revisionNo}판, ${timeAgo(doc.updatedAt)} 고침`} />}
      />
    </section>
  )
}

function RecentList() {
  const list = useWikiRecent()
  return (
    <section className={styles.page}>
      <title>최근 수정 | 써머키</title>
      <ListHeader title="최근 수정" />
      <InfiniteList query={list} noun="최근 수정" empty={<p className={styles.muted}>아직 고친 문서가 없어요</p>} renderItem={(r) => <WikiRow key={r.id} slug={r.slug} title={r.title} meta={recentMeta(r)} />} />
    </section>
  )
}
