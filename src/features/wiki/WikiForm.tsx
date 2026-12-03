import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check, History, Pencil, TriangleAlert } from 'lucide-react'
import { Link, useBeforeUnload, useBlocker, useNavigate } from 'react-router'
import { ApiError, type FieldError } from '../../shared/api'
import { Markdown } from '../../shared/markdown/Markdown'
import { Button, Chip, ConfirmModal, Input, SecretConfirm, Tag, Textarea, buttonClass, iconButtonClass, useToast } from '../../shared/ui'
import type { Me } from '../auth'
import { useProfile } from '../user'
import {
  WIKI_BODY_MAX, WIKI_KINDS, WIKI_SUMMARY_MAX, WIKI_TITLE_MAX, WIKI_TITLE_RULE, createWiki, editWiki, editorName, fetchRevision, toSlug, wikiKey, wikiKindLabel, wikiPath,
  type Revision, type WikiDocument,
} from './api'
import { diffLines } from './diff'
import { DiffView } from './DiffView'
import { clearWikiDraft, draftKey, readWikiDraft, saveWikiDraft, type WikiDraft, type WikiFields } from './draft'
import styles from './WikiForm.module.css'

type Props = {
  me: Me
  // 편집이면 고칠 문서
  doc?: WikiDocument
  initial: WikiFields
}

type Errors = Partial<Record<'title' | 'kind' | 'body' | 'summary', string>>
type Banner = { kind: 'fail' | 'notice'; title: string; text: string }

const time = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' })
const fieldLabel: Record<string, string> = { title: '문서 제목', body: '본문', summary: '무엇을 고쳤나요' }
const SECRET = /(sk-[A-Za-z0-9_-]{16,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|AIza[0-9A-Za-z_-]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/

// 브라우저에서 한 번 먼저 찾는다. 최종 판단은 서버
function findSecrets(fields: WikiFields): FieldError[] {
  return (['title', 'body', 'summary'] as const).flatMap((field) => {
    const line = fields[field].split('\n').findIndex((l) => SECRET.test(l))
    return line < 0 ? [] : [{ field, message: `${line + 1}번째 줄에 인증 키처럼 보이는 값이 있어요` }]
  })
}

// 위키 새 문서와 편집이 함께 쓰는 양식
export function WikiForm({ me, doc, initial }: Props) {
  const editing = doc !== undefined
  const key = draftKey(me.id, doc?.slug)
  const profile = useProfile(me.nickname ?? '')
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [fields, setFields] = useState(initial)
  const [base, setBase] = useState<{ no: number; body: string }>(() => ({ no: doc?.revisionNo ?? 0, body: doc?.body ?? '' }))
  const [restore, setRestore] = useState<WikiDraft | null>(() => {
    const draft = readWikiDraft(key)
    return draft && JSON.stringify(draft.fields) !== JSON.stringify(initial) ? draft : null
  })
  const [tab, setTab] = useState<'write' | 'preview'>('write')
  const [errors, setErrors] = useState<Errors>({})
  const [banner, setBanner] = useState<Banner>()
  const [taken, setTaken] = useState<string | null>(null)
  const [conflict, setConflict] = useState<Revision | null>(null)
  const [comparing, setComparing] = useState(false)
  const [merged, setMerged] = useState<Revision | null>(null)
  const [secret, setSecret] = useState<FieldError[] | null>(null)
  const [sending, setSending] = useState(false)
  const [savedAt, setSavedAt] = useState<string>()
  const leaving = useRef(false)
  const alerts = useRef<HTMLDivElement>(null)
  const dirty = JSON.stringify(fields) !== JSON.stringify(initial)

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname)
  useBeforeUnload((event) => {
    if (dirty && !leaving.current) event.preventDefault()
  })

  // 쓰는 중에는 1초 쉬면 이 기기에 임시 저장한다. 복구를 묻는 동안은 덮어쓰지 않는다
  useEffect(() => {
    if (!dirty || restore) return
    const timer = setTimeout(() => {
      const at = saveWikiDraft(key, { fields, baseRevisionNo: editing ? base.no : undefined })
      if (at) setSavedAt(at)
    }, 1000)
    return () => clearTimeout(timer)
  }, [fields, dirty, restore, key, editing, base.no])

  // 저장 실패나 충돌 안내가 뜨면 화면 위로 옮겨 바로 보이게 한다
  useEffect(() => {
    if (!banner && !conflict) return
    alerts.current?.scrollIntoView?.({ block: 'start' })
    alerts.current?.focus({ preventScroll: true })
  }, [banner, conflict])

  const set = (patch: Partial<WikiFields>) => {
    setFields((f) => ({ ...f, ...patch }))
    setErrors((e) => {
      const next = { ...e }
      for (const k of Object.keys(patch)) delete next[k as keyof Errors]
      return next
    })
    if ('title' in patch) setTaken(null)
  }

  function validate(): Errors {
    const e: Errors = {}
    if (!editing) {
      if (!fields.kind) e.kind = '문서 종류를 골라 주세요'
      if (!fields.title.trim()) e.title = '문서 제목을 적어 주세요'
      else if (!WIKI_TITLE_RULE.test(fields.title.trim())) e.title = '한글, 영문, 숫자, 공백과 . _ + - 만 쓸 수 있어요'
    }
    if (!fields.body.trim()) e.body = '본문을 적어 주세요'
    else if (fields.body.length > WIKI_BODY_MAX) e.body = `본문은 ${WIKI_BODY_MAX.toLocaleString()}자까지 적을 수 있어요`
    if (editing && !fields.summary.trim()) e.summary = '무엇을 고쳤는지 한 줄로 적어 주세요'
    if (fields.summary.length > WIKI_SUMMARY_MAX) e.summary = `${WIKI_SUMMARY_MAX}자까지 적을 수 있어요`
    return e
  }

  function focusFirst(e: Errors) {
    const first = (['kind', 'title', 'body', 'summary'] as const).find((k) => e[k])
    if (!first) return
    setTab('write')
    setTimeout(() => document.getElementById(`wiki-${first}`)?.focus())
  }

  async function submit(confirm?: boolean) {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return focusFirst(e)
    const found = confirm ? [] : findSecrets(fields)
    if (found.length) return setSecret(found)
    setSecret(null)
    setSending(true)
    setBanner(undefined)
    try {
      const summary = fields.summary.trim() || undefined
      const saved = editing
        ? await editWiki(doc.slug, { body: fields.body, summary, baseRevisionNo: base.no, confirm })
        : await createWiki({ title: fields.title.trim(), kind: fields.kind!, body: fields.body, summary, confirm })
      leaving.current = true
      clearWikiDraft(key)
      queryClient.setQueryData(wikiKey(saved.slug), saved)
      queryClient.invalidateQueries({ queryKey: ['wiki'] })
      toast({ kind: 'success', message: editing ? '문서를 고쳤어요' : '새 문서를 만들었어요' })
      navigate(wikiPath(saved.slug), { replace: editing })
    } catch (error) {
      handleError(error)
    } finally {
      setSending(false)
    }
  }

  function handleError(error: unknown) {
    if (!(error instanceof ApiError)) {
      setBanner({ kind: 'fail', title: '저장하지 못했어요', text: '입력한 내용은 그대로 있어요. 잠시 뒤 다시 시도해 주세요.' })
      return
    }
    if (error.code === 'SECRET_DETECTED') return setSecret(error.fieldErrors)
    if (error.code === 'WIKI_CONFLICT' && error.body.current) {
      setConflict(error.body.current as Revision)
      setMerged(null)
      // 비교 기준은 편집을 시작한 판의 본문. 임시 저장본을 이어 쓰면 화면의 문서와 다를 수 있어 다시 받는다
      if (doc) fetchRevision(doc.slug, base.no).then((r) => setBase({ no: r.revisionNo, body: r.body ?? '' }), () => {})
      return
    }
    if (error.code === 'WIKI_SLUG_TAKEN') {
      const slug = error.body.slug
      setTaken(typeof slug === 'string' && slug.length > 0 ? slug : toSlug(fields.title))
      setErrors({ title: '같은 이름의 문서가 이미 있어요' })
      return focusFirst({ title: 'x' })
    }
    if (error.code === 'NEW_MEMBER_LINK_LIMIT') {
      const joined = profile.data?.createdAt ? new Date(new Date(profile.data.createdAt).getTime() + 7 * 86_400_000) : null
      setBanner({
        kind: 'notice',
        title: '외부 링크는 2개까지 넣을 수 있어요',
        text: `가입한 지 7일이 지나지 않은 회원은 글과 위키 문서마다 외부 링크를 2개까지 넣을 수 있어요.${joined ? ` ${joined.getMonth() + 1}월 ${joined.getDate()}일부터는 제한 없이 넣을 수 있어요.` : ''}`,
      })
      return
    }
    if (error.code === 'WIKI_LOCKED') return setBanner({ kind: 'notice', title: '운영자가 잠근 문서예요', text: '잠긴 문서는 운영자만 고칠 수 있어요. 고칠 내용은 문서의 댓글로 남겨 주세요.' })
    if (error.status === 403) return setBanner({ kind: 'notice', title: '지금은 고칠 수 없어요', text: '계정이 제한되어 지금은 읽기만 할 수 있어요. 제한 사유는 알림에서 볼 수 있어요.' })
    if (error.status === 401) return setBanner({ kind: 'fail', title: '로그인이 풀렸어요', text: '입력한 내용은 이 기기에 임시 저장돼 있어요. 다시 로그인한 뒤 저장해 주세요.' })
    if (error.fieldErrors.length) {
      const e: Errors = {}
      for (const f of error.fieldErrors) if (f.field in fieldLabel || f.field === 'kind') e[f.field as keyof Errors] = f.message
      setErrors(e)
      return focusFirst(e)
    }
    setBanner({ kind: 'fail', title: '저장하지 못했어요', text: '입력한 내용은 그대로 있어요. 잠시 뒤 다시 시도해 주세요.' })
  }

  // 다른 사람이 고친 판을 새 기준으로 삼고, 내 입력은 그대로 둔 채 나란히 보며 합친다
  function mergeWith(current: Revision) {
    setBase({ no: current.revisionNo, body: current.body ?? '' })
    setMerged(current)
    setConflict(null)
    setComparing(false)
    setTimeout(() => document.getElementById('wiki-body')?.focus())
  }

  const back = () => navigate(editing ? wikiPath(doc.slug) : '/wiki')
  const otherName = conflict ? editorName(conflict.editor) : ''

  if (comparing && conflict) {
    return (
      <section className={styles.page}>
        <title>바뀐 내용 | 써머키</title>
        <header className={styles.header}>
          <button type="button" className={iconButtonClass} aria-label="편집으로 돌아가기" onClick={() => setComparing(false)}><ArrowLeft aria-hidden /></button>
          <h1 className="text-headline">바뀐 내용</h1>
        </header>
        <p className={styles.muted}>{otherName}님이 편집하는 동안 문서를 고쳤어요. 내 수정과 겹치는 부분을 확인하고 합쳐 주세요.</p>
        <h2 className="text-body-2-strong">{otherName}님이 고친 부분</h2>
        <DiffView lines={diffLines(base.body, conflict.body ?? '')} />
        <h2 className="text-body-2-strong">내가 고친 부분</h2>
        <DiffView lines={diffLines(base.body, fields.body)} />
        <div className={styles.footer}>
          <Button variant="secondary" onClick={() => setComparing(false)}>내 수정으로 돌아가기</Button>
          <Button onClick={() => mergeWith(conflict)}>합쳐서 고치기</Button>
        </div>
      </section>
    )
  }

  return (
    <section className={styles.page}>
      <title>{`${editing ? '위키 고치기' : '새 위키 문서'} | 써머키`}</title>
      <header className={styles.header}>
        <button type="button" className={iconButtonClass} aria-label={editing ? '문서로 돌아가기' : '위키로 돌아가기'} onClick={back}><ArrowLeft aria-hidden /></button>
        <h1 className="text-headline">{editing ? '위키 고치기' : '새 위키 문서'}</h1>
      </header>

      <div ref={alerts} tabIndex={-1} className={styles.alerts}>
      {restore && (
        <div className={styles.notice} role="alert">
          <History aria-hidden />
          <div>
            <p className="text-body-2-strong">임시 저장된 내용이 있어요</p>
            <p>{time.format(new Date(restore.savedAt))}에 이 기기에 저장한 내용이에요. 이어서 쓸까요?</p>
            <div className={styles.inlineActions}>
              <Button variant="secondary" onClick={() => { clearWikiDraft(key); setRestore(null) }}>새로 쓰기</Button>
              <Button
                onClick={() => {
                  setFields(restore.fields)
                  if (restore.baseRevisionNo) setBase((b) => ({ ...b, no: restore.baseRevisionNo! }))
                  setRestore(null)
                }}
              >
                이어서 쓰기
              </Button>
            </div>
          </div>
        </div>
      )}

      {conflict && (
        <div className={styles.warning} role="alert">
          <TriangleAlert aria-hidden />
          <div>
            <p className="text-body-2-strong">다른 사람이 먼저 고쳤어요</p>
            <p>편집하는 동안 {otherName}님이 문서를 고쳤어요. 바뀐 내용을 보고 내 수정과 합쳐 주세요.</p>
            <Button variant="secondary" className={styles.bannerButton} onClick={() => setComparing(true)}>바뀐 내용 보기</Button>
          </div>
        </div>
      )}

      {banner && (
        <div className={banner.kind === 'fail' ? styles.fail : styles.warning} role="alert">
          <TriangleAlert aria-hidden />
          <div>
            <p className="text-body-2-strong">{banner.title}</p>
            <p>{banner.text}</p>
            {banner.kind === 'fail' && <Button variant="ghost" className={styles.bannerButton} onClick={() => submit()}>다시 시도</Button>}
          </div>
        </div>
      )}

      </div>

      {editing ? (
        <div className={styles.readonly}>
          <span className={styles.label}>고치는 문서</span>
          <span className="text-headline">{doc.title} <Tag kind="neutral">{wikiKindLabel[doc.kind]}</Tag></span>
        </div>
      ) : (
        <>
          <fieldset className={styles.kinds} aria-describedby={errors.kind ? 'wiki-kind-error' : undefined}>
            <legend className={styles.label}>종류</legend>
            <div className={styles.chips} id="wiki-kind" tabIndex={-1}>
              {WIKI_KINDS.map((k) => <Chip key={k} selected={fields.kind === k} onClick={() => set({ kind: k })}>{wikiKindLabel[k]}</Chip>)}
            </div>
            {errors.kind && <p id="wiki-kind-error" className={styles.error} role="alert">{errors.kind}</p>}
          </fieldset>
          <Input id="wiki-title" label="문서 제목" value={fields.title} onChange={(e) => set({ title: e.target.value })} maxLength={WIKI_TITLE_MAX} error={errors.title} helper="제목이 문서 주소가 되고 나중에 바꿀 수 없어요" />
          {taken && (
            <div className={styles.taken}>
              <p>이미 있는 문서를 고쳐 주세요. 같은 내용이 두 문서로 나뉘면 찾기 어려워요.</p>
              <Link to={`${wikiPath(taken)}/edit`} className={buttonClass('secondary')}><Pencil aria-hidden size={16} />이 문서 고치기</Link>
            </div>
          )}
        </>
      )}

      <div className={styles.tabs} role="tablist" aria-label="작성과 미리보기">
        {(['write', 'preview'] as const).map((k) => (
          <button key={k} type="button" role="tab" id={`wiki-tab-${k}`} aria-selected={tab === k} aria-controls={`wiki-panel-${k}`} className={styles.tab} onClick={() => setTab(k)}>
            {k === 'write' ? '본문' : '미리보기'}
          </button>
        ))}
      </div>
      {tab === 'preview' ? (
        <div id="wiki-panel-preview" role="tabpanel" aria-labelledby="wiki-tab-preview" className={styles.preview}>
          {fields.body.trim() ? <Markdown>{fields.body}</Markdown> : <p className={styles.muted}>본문을 쓰면 여기에 보여요</p>}
        </div>
      ) : (
        <div id="wiki-panel-write" role="tabpanel" aria-labelledby="wiki-tab-write" className={styles.fields}>
          {merged && (
            <details className={styles.merged} open>
              <summary>{editorName(merged.editor)}님이 고친 {merged.revisionNo}판과 비교하며 합치기</summary>
              <DiffView lines={diffLines(merged.body ?? '', fields.body)} />
              <p className={styles.muted}>빨간 줄은 {editorName(merged.editor)}님 판에만 있고 초록 줄은 내 입력에만 있어요. 필요한 줄을 본문에 옮긴 뒤 저장해 주세요.</p>
            </details>
          )}
          <Textarea id="wiki-body" label="본문" value={fields.body} onChange={(e) => set({ body: e.target.value })} error={errors.body} rows={16} helper="Markdown으로 쓸 수 있어요. ## 제목은 목차가 돼요" />
          {savedAt && <p className={styles.saved} role="status"><Check aria-hidden />{time.format(new Date(savedAt))} 임시 저장됨</p>}
        </div>
      )}

      <Input
        id="wiki-summary"
        label={editing ? '무엇을 고쳤나요' : '무엇을 썼나요 (선택)'}
        value={fields.summary}
        onChange={(e) => set({ summary: e.target.value })}
        maxLength={WIKI_SUMMARY_MAX}
        error={errors.summary}
        helper={`수정 이력에 한 줄로 남아요. ${fields.summary.length}/${WIKI_SUMMARY_MAX}`}
      />

      <p className={styles.muted}>저장하면 본문과 수정 이력이 공개되고 다른 회원이 편집할 수 있어요. <Link to="/guide/license" target="_blank" rel="noopener">위키 기여 조건 보기</Link></p>
      <div className={styles.footer}>
        <Button variant="secondary" onClick={back}>취소</Button>
        <Button onClick={() => submit()} loading={sending}>저장</Button>
      </div>

      <SecretConfirm findings={secret} fieldLabel={(f) => fieldLabel[f] ?? ''} onConfirm={() => submit(true)} onCancel={() => setSecret(null)} />
      <ConfirmModal
        open={blocker.state === 'blocked'}
        kind="destructive"
        title={editing ? '고친 내용을 버릴까요?' : '쓴 내용을 버릴까요?'}
        body="이 기기에 임시 저장된 내용은 남아 있어 다음에 이어서 쓸 수 있어요"
        cancelLabel="계속 쓰기"
        confirmLabel="나가기"
        onConfirm={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      />
    </section>
  )
}
