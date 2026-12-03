import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, History, Lock, TriangleAlert } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useLoginPrompt, useMe } from '../../features/auth'
import { editorName, revertWiki, useRevision, useRevisions, useWikiDoc, wikiKey, wikiPath, type Revision, type WikiDocument } from '../../features/wiki/api'
import { diffLines } from '../../features/wiki/diff'
import { DiffView } from '../../features/wiki/DiffView'
import { ApiError } from '../../shared/api'
import { Avatar, Button, ConfirmModal, InfiniteList, Select, Tag, buttonClass, iconButtonClass, useToast } from '../../shared/ui'
import NotFoundPage from '../not-found/NotFoundPage'
import { ErrorScreen } from '../error/ErrorScreen'
import { errorKind } from '../error/errorKind'
import styles from './WikiHistoryPage.module.css'

const stamp = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const when = (iso: string) => stamp.format(new Date(iso))

export default function WikiHistoryPage() {
  const { slug = '' } = useParams()
  const doc = useWikiDoc(slug)
  if (doc.isPending) return <p className={styles.muted} role="status">수정 이력을 불러오는 중이에요</p>
  if (doc.isError) {
    if (doc.error instanceof ApiError && doc.error.status === 404) return <NotFoundPage />
    return <ErrorScreen kind={errorKind(doc.error)} onRetry={() => doc.refetch()} />
  }
  return <HistoryView doc={doc.data} />
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={styles.state} role="alert">
      <TriangleAlert aria-hidden />
      <p className="text-headline">수정 이력을 불러오지 못했어요</p>
      <Button variant="secondary" onClick={onRetry}>다시 시도</Button>
    </div>
  )
}

// 되돌리기 확인과 요청. 이력 목록과 비교 화면이 함께 쓴다
function useRevert(doc: WikiDocument) {
  const { data: me } = useMe()
  const requestLogin = useLoginPrompt()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [target, setTarget] = useState<(Pick<Revision, 'revisionNo' | 'editor'> & { baseRevisionNo: number }) | null>(null)
  const [pending, setPending] = useState(false)
  const canRevert = !doc.locked || me?.role === 'ADMIN'

  function ask(revision: Revision) {
    if (!me) return requestLogin('되돌리려면 로그인해 주세요')
    if (me.status === 'RESTRICTED') return toast({ kind: 'error', message: '계정이 제한되어 지금은 되돌릴 수 없어요. 제한 사유는 알림에서 볼 수 있어요' })
    setTarget({ revisionNo: revision.revisionNo, editor: revision.editor, baseRevisionNo: doc.revisionNo })
  }

  async function run() {
    if (!target) return
    setPending(true)
    try {
      const saved = await revertWiki(doc.slug, target.revisionNo, target.baseRevisionNo)
      queryClient.setQueryData(wikiKey(doc.slug), saved)
      await queryClient.invalidateQueries({ queryKey: ['wiki'] })
      toast({ kind: 'success', message: `${target.revisionNo}판으로 되돌렸어요` })
      navigate(wikiPath(doc.slug))
    } catch (error) {
      const code = error instanceof ApiError ? error.code : ''
      if (code === 'WIKI_CONFLICT') await queryClient.invalidateQueries({ queryKey: ['wiki'] })
      toast({
        kind: 'error',
        message:
          code === 'WIKI_CONFLICT' ? '그사이 다른 사람이 문서를 고쳤어요. 이력을 새로 불러왔으니 다시 확인해 주세요'
            : code === 'WIKI_LOCKED' ? '운영자가 잠근 문서라 되돌릴 수 없어요'
              : code === 'WIKI_REVERT_INVALID' ? '지금 판보다 이전 판으로만 되돌릴 수 있어요'
                : '되돌리지 못했어요. 잠시 뒤 다시 시도해 주세요',
      })
    } finally {
      setPending(false)
      setTarget(null)
    }
  }

  const modal = (
    <ConfirmModal
      open={target !== null}
      title={`${target?.revisionNo}판으로 되돌릴까요?`}
      body={`${target?.editor ? `${editorName(target.editor)}님이 고친 ` : ''}${target?.revisionNo}판의 내용으로 새 판을 만들어요. 그 뒤의 수정은 이력에 그대로 남아요.`}
      confirmLabel="되돌리기"
      loading={pending}
      onConfirm={run}
      onCancel={() => setTarget(null)}
    />
  )
  return { canRevert, ask, modal }
}

function HistoryView({ doc }: { doc: WikiDocument }) {
  const [params] = useSearchParams()
  const from = Number(params.get('from'))
  const to = Number(params.get('to'))
  if (Number.isInteger(from) && Number.isInteger(to) && from > 0 && to > 0 && from <= doc.revisionNo && to <= doc.revisionNo) {
    return <Compare doc={doc} from={from} to={to} />
  }
  return <RevisionList doc={doc} />
}

function Header({ doc, title, back }: { doc: WikiDocument; title: string; back: string }) {
  return (
    <>
      <title>{`${title} | ${doc.title} | 써머키 위키`}</title>
      <header className={styles.header}>
        <Link to={back} className={iconButtonClass} aria-label="뒤로 가기"><ArrowLeft aria-hidden /></Link>
        <h1 className="text-headline">{title}</h1>
      </header>
    </>
  )
}

function RevisionList({ doc }: { doc: WikiDocument }) {
  const revisions = useRevisions(doc.slug)
  const queryClient = useQueryClient()
  const latestNo = revisions.data?.pages[0]?.items[0]?.revisionNo
  const { canRevert, ask, modal } = useRevert(doc)
  const base = `${wikiPath(doc.slug)}/history`

  useEffect(() => {
    if (latestNo && latestNo > doc.revisionNo) {
      void queryClient.invalidateQueries({ queryKey: wikiKey(doc.slug), exact: true })
    }
  }, [latestNo, doc.revisionNo, doc.slug, queryClient])

  return (
    <section className={styles.page}>
      <Header doc={doc} title="수정 이력" back={wikiPath(doc.slug)} />
      <div>
        <h2 className="text-headline">{doc.title}</h2>
        <p className={styles.muted}>{doc.revisionNo}번 고쳤어요</p>
      </div>
      {doc.locked && !canRevert && (
        <div className={styles.notice} role="note">
          <Lock aria-hidden />
          <p>운영자가 잠근 문서라 이전 판으로 되돌릴 수 없어요. 비교는 할 수 있어요.</p>
        </div>
      )}
      {doc.revisionNo === 1 && (
        <div className={styles.notice} role="note">
          <History aria-hidden />
          <p>아직 처음 쓴 판만 있어요. 누군가 고치면 여기서 바뀐 부분을 비교할 수 있어요.</p>
        </div>
      )}
      <InfiniteList
        query={revisions}
        noun="이력"
        empty={<p className={styles.muted}>수정 이력이 없어요</p>}
        renderItem={(r: Revision) => {
          const current = r.revisionNo === doc.revisionNo
          return (
            <li key={r.id} className={styles.row}>
              <Avatar nickname={editorName(r.editor)} src={r.editor?.profileImageUrl ?? null} size={32} />
              <div className={styles.rowMain}>
                <p className={styles.meta}>
                  <span>{r.revisionNo}판</span>
                  <span className={styles.name}>{editorName(r.editor)}</span>
                  <span>{when(r.createdAt)}</span>
                  {current && <Tag kind="neutral">지금 판</Tag>}
                </p>
                <p>{r.revertedFrom ? `${r.revertedFrom}판으로 되돌림` : r.summary || (r.revisionNo === 1 ? '처음 작성' : '요약 없음')}</p>
                <div className={styles.actions}>
                  {r.revisionNo > 1 && <Link to={`${base}?from=${r.revisionNo - 1}&to=${r.revisionNo}`} className={buttonClass('ghost')} aria-label={`${r.revisionNo}판 바뀐 부분 비교`}>비교</Link>}
                  {!current && canRevert && (
                    <Button variant="secondary" icon={<History aria-hidden />} onClick={() => ask(r)} aria-label={`${r.revisionNo}판으로 되돌리기`}>되돌리기</Button>
                  )}
                </div>
              </div>
            </li>
          )
        }}
      />
      {modal}
    </section>
  )
}

function Compare({ doc, from, to }: { doc: WikiDocument; from: number; to: number }) {
  const navigate = useNavigate()
  const older = useRevision(doc.slug, Math.min(from, to))
  const newer = useRevision(doc.slug, Math.max(from, to))
  const { canRevert, ask, modal } = useRevert(doc)
  const base = `${wikiPath(doc.slug)}/history`
  const numbers = Array.from({ length: doc.revisionNo }, (_, i) => doc.revisionNo - i)
  const options = numbers.map((n) => ({ value: String(n), label: n === doc.revisionNo ? `${n}판 (지금 판)` : `${n}판` }))
  const pick = (a: number, b: number) => navigate(`${base}?from=${a}&to=${b}`, { replace: true })

  const lines = older.data && newer.data ? diffLines(older.data.body ?? '', newer.data.body ?? '') : null
  const added = lines?.filter((l) => l.kind === 'add').length ?? 0
  const removed = lines?.filter((l) => l.kind === 'del').length ?? 0

  return (
    <section className={styles.page}>
      <Header doc={doc} title="변경 비교" back={base} />
      <h2 className="text-headline">{doc.title}</h2>
      <div className={styles.pickers}>
        <Select label="이전 판" value={String(Math.min(from, to))} options={options} onChange={(e) => pick(Number(e.target.value), Math.max(from, to))} />
        <Select label="비교할 판" value={String(Math.max(from, to))} options={options} onChange={(e) => pick(Math.min(from, to), Number(e.target.value))} />
      </div>
      {older.isError || newer.isError ? (
        <LoadFailed onRetry={() => { older.refetch(); newer.refetch() }} />
      ) : !lines ? (
        <p className={styles.muted} role="status">두 판을 불러오는 중이에요</p>
      ) : (
        <>
          <div className={styles.cards}>
            {[older.data!, newer.data!].map((r, i) => (
              <div key={i} className={styles.card}>
                <span className={styles.muted}>{i === 0 ? '이전 판' : '비교할 판'} {r.revisionNo}판</span>
                <span className="text-body-2-strong">{editorName(r.editor)}</span>
                <span className={styles.muted}>{when(r.createdAt)}</span>
              </div>
            ))}
          </div>
          <p className={styles.summary}><strong>{added}줄 추가, {removed}줄 삭제</strong> <span className={styles.add}>+ 추가</span> <span className={styles.del}>- 삭제</span></p>
          <DiffView lines={lines} />
          {Math.min(from, to) < doc.revisionNo && canRevert && (
            <div className={styles.footer}>
              <Button variant="secondary" icon={<History aria-hidden />} onClick={() => ask(older.data!)}>{older.data!.revisionNo}판으로 되돌리기</Button>
            </div>
          )}
        </>
      )}
      {modal}
    </section>
  )
}
