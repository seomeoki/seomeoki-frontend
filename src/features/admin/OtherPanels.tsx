import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { useProfile } from '../user'
import { editorName, useWikiDoc, useWikiRecent, wikiPath, type Revision } from '../wiki/api'
import { ApiError } from '../../shared/api'
import { Button, ConfirmModal, InfiniteList, Input, Modal, Select, Tag, Textarea, useToast } from '../../shared/ui'
import { REASON_MAX, createTaxonomy, lockWiki, restrictUser, updateTaxonomy, useAdminTaxonomy, useEmptySearches, useRestrictedUsers, useToolRequests, type AdminTaxonomyItem, type TaxonomyKind } from './api'
import styles from './Admin.module.css'

const stamp = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

// 계정 제한. 닉네임으로 회원을 찾아 제한하거나 푼다
export function UsersPanel() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const [nickname, setNickname] = useState('')
  const profile = useProfile(nickname)
  const restricted = useRestrictedUsers()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState<{ id: number; name: string; restrict: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  async function run() {
    if (!pending) return
    setBusy(true)
    try {
      await restrictUser(pending.id, pending.restrict, pending.restrict ? reason.trim() : undefined)
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users/restricted'] })
      toast({ kind: 'success', message: pending.restrict ? `${pending.name}님의 계정을 제한했어요` : `${pending.name}님의 제한을 풀었어요` })
      setReason('')
    } catch (e) {
      const code = e instanceof ApiError ? e.code : ''
      const message = code === 'CANNOT_RESTRICT_ADMIN' ? '운영자 계정은 제한할 수 없어요' : code === 'USER_NOT_FOUND' ? '찾을 수 없는 회원이에요' : '처리하지 못했어요. 잠시 뒤 다시 시도해 주세요'
      if (pending.restrict) setError(message)
      else toast({ kind: 'error', message })
    } finally {
      setBusy(false)
      setPending(null)
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="admin-title">
      <h1 id="admin-title" className="text-title-2">계정 제한</h1>
      <p className={styles.lead}>제한된 회원은 글, 댓글, 위키를 쓸 수 없고 읽기만 할 수 있어요. 제한 사유는 회원에게 알림으로 전달돼요. 운영자 계정은 제한할 수 없어요.</p>
      <form className={styles.form} onSubmit={(e) => { e.preventDefault(); setError(undefined); setReason(''); if (nickname === text.trim()) void profile.refetch(); else setNickname(text.trim()) }}>
        <Input label="닉네임" value={text} onChange={(e) => setText(e.target.value)} maxLength={20} />
        <Button type="submit" variant="secondary" disabled={!text.trim()}>회원 찾기</Button>
      </form>
      {nickname && (
        <div className={styles.card}>
          {profile.isPending ? <p className={styles.muted} role="status">회원을 찾는 중이에요</p>
            : profile.isError ? <p className={styles.error} role="alert">{profile.error instanceof ApiError && profile.error.status === 404 ? '찾을 수 없는 회원이에요' : '회원을 불러오지 못했어요'}</p>
              : (
                <>
                  <p><Link to={`/users/${encodeURIComponent(profile.data.nickname)}`} className="text-body-2-strong">{profile.data.nickname}</Link></p>
                  <Textarea label="제한 사유" value={reason} onChange={(e) => { setReason(e.target.value); setError(undefined) }} maxLength={REASON_MAX} showCounter rows={2} error={error} />
                  <div className={styles.actions}>
                    <Button variant="secondary" onClick={() => (reason.trim() ? setPending({ id: profile.data.id, name: profile.data.nickname, restrict: true }) : setError('제한 사유를 적어 주세요'))}>계정 제한하기</Button>
                  </div>
                </>
              )}
        </div>
      )}
      <h2 className="text-headline">제한된 계정</h2>
      <InfiniteList
        query={restricted}
        noun="제한된 계정"
        empty={<p className={styles.muted}>제한된 계정이 없어요</p>}
        renderItem={(item) => {
          const name = item.nickname || `회원 ${item.id}`
          return (
            <li key={item.id} className={styles.row}>
              <div className={styles.cellMain}>
                <span className="text-body-2-strong">{name}</span>
                {item.restrictedReason && <span className={styles.muted}>사유 {item.restrictedReason}</span>}
              </div>
              <div className={styles.actions}>
                {item.restrictedAt && <span className={styles.muted}>제한한 날 {new Date(item.restrictedAt).toLocaleDateString('ko-KR')}</span>}
                <Tag kind="error" icon={<TriangleAlert aria-hidden size={14} />}>제한 중</Tag>
                <Button variant="secondary" onClick={() => setPending({ id: item.id, name, restrict: false })}>제한 풀기</Button>
              </div>
            </li>
          )
        }}
      />
      <ConfirmModal
        open={pending !== null}
        kind={pending?.restrict ? 'destructive' : 'default'}
        title={pending?.restrict ? `${pending?.name}님의 계정을 제한할까요?` : `${pending?.name}님의 제한을 풀까요?`}
        body={pending?.restrict ? '쓰기가 막히고 회원에게 사유가 전달돼요. 나중에 풀 수 있어요' : '다시 글과 댓글, 위키를 쓸 수 있게 돼요'}
        confirmLabel={pending?.restrict ? '제한하기' : '제한 풀기'}
        loading={busy}
        onConfirm={run}
        onCancel={() => setPending(null)}
      />
    </section>
  )
}

// 분류 관리. 쓰인 분류는 지우지 않고 꺼 둔다. slug는 바꿀 수 없다
export function TaxonomyPanel() {
  const [kind, setKind] = useState<TaxonomyKind>('topics')
  return (
    <section className={styles.panel} aria-labelledby="admin-title">
      <h1 id="admin-title" className="text-title-2">분류 관리</h1>
      <p className={styles.lead}>주제와 도구를 더하고 이름과 순서를 바꿔요. 이미 글에 쓰인 분류는 지우지 않고 꺼 둬요. 주소에 쓰이는 영문 이름은 만든 뒤 바꿀 수 없어요.</p>
      <div className={styles.tabs} role="tablist" aria-label="분류 종류">
        {(['topics', 'tools'] as const).map((k) => (
          <Button key={k} role="tab" aria-selected={kind === k} variant={kind === k ? 'secondary' : 'ghost'} onClick={() => setKind(k)}>{k === 'topics' ? '주제' : '도구'}</Button>
        ))}
      </div>
      <TaxonomyList key={kind} kind={kind} />
      {kind === 'tools' && <ToolRequests />}
    </section>
  )
}

function TaxonomyList({ kind }: { kind: TaxonomyKind }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const list = useAdminTaxonomy(kind)
  const noun = kind === 'topics' ? '주제' : '도구'
  const [form, setForm] = useState({ slug: '', name: '', sortOrder: '' })
  const [errors, setErrors] = useState<{ slug?: string; name?: string }>({})
  const [turningOff, setTurningOff] = useState<AdminTaxonomyItem | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ['admin', kind] }), queryClient.invalidateQueries({ queryKey: [kind] })])

  async function add() {
    const e = {
      slug: /^[a-z0-9]+(-[a-z0-9]+)*$/.test(form.slug) ? undefined : '영문 소문자, 숫자, 붙임표로 적어 주세요',
      name: form.name.trim() ? undefined : '이름을 적어 주세요',
    }
    setErrors(e)
    if (e.slug || e.name) return
    setBusy(true)
    try {
      await createTaxonomy(kind, { slug: form.slug, name: form.name.trim(), sortOrder: form.sortOrder ? Number(form.sortOrder) : undefined })
      await refresh()
      toast({ kind: 'success', message: `${noun}를 더했어요` })
      setForm({ slug: '', name: '', sortOrder: '' })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'SLUG_TAKEN') setErrors({ slug: '이미 쓰고 있는 영문 이름이에요' })
      else toast({ kind: 'error', message: `${noun}를 더하지 못했어요. 잠시 뒤 다시 시도해 주세요` })
    } finally {
      setBusy(false)
    }
  }

  async function change(item: AdminTaxonomyItem, patch: { name?: string; sortOrder?: number; active?: boolean }) {
    try {
      await updateTaxonomy(kind, item.id, patch)
      await refresh()
      toast({ kind: 'success', message: patch.active === false ? '선택한 분류를 꺼 뒀어요' : patch.active ? '선택한 분류를 다시 켰어요' : '바꿨어요' })
      return true
    } catch {
      toast({ kind: 'error', message: '바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요' })
      return false
    } finally {
      setTurningOff(null)
    }
  }

  return (
    <>
      <form className={styles.form} onSubmit={(e) => { e.preventDefault(); add() }} aria-label={`${noun} 추가`}>
        <Input label="영문 이름" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.trim() })} maxLength={50} error={errors.slug} placeholder="daily-life" />
        <Input label="이름" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={50} error={errors.name} />
        <Input label="순서" inputMode="numeric" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value.replace(/\D/g, '') })} />
        <Button type="submit" icon={<Plus aria-hidden />} loading={busy}>{noun} 추가</Button>
      </form>
      {list.isPending ? <p className={styles.muted} role="status">불러오는 중이에요</p>
        : list.isError ? <div role="alert"><p className={styles.error}>{noun}를 불러오지 못했어요</p><Button variant="secondary" onClick={() => list.refetch()}>다시 시도</Button></div>
          : (
            <div className={styles.tableWrap}><table className={styles.table}>
              <thead><tr><th>이름</th><th>영문 이름</th><th>순서</th><th>상태</th><th>바꾸기</th></tr></thead>
              <tbody>
                {list.data.map((item) => <TaxonomyRow key={item.id} item={item} onChange={(p) => change(item, p)} onTurnOff={() => setTurningOff(item)} />)}
              </tbody>
            </table></div>
          )}
      <ConfirmModal
        open={turningOff !== null}
        title={`분류를 꺼 둘까요? (${turningOff?.name ?? ''})`}
        body="새 글과 프로필에서 고를 수 없게 돼요. 이미 쓰인 글에는 그대로 남고 나중에 다시 켤 수 있어요"
        confirmLabel="꺼 두기"
        onConfirm={() => turningOff && change(turningOff, { active: false })}
        onCancel={() => setTurningOff(null)}
      />
    </>
  )
}

function TaxonomyRow({ item, onChange, onTurnOff }: { item: AdminTaxonomyItem; onChange: (p: { name?: string; sortOrder?: number; active?: boolean }) => Promise<boolean>; onTurnOff: () => void }) {
  const [draftName, setName] = useState<string>()
  const [draftOrder, setOrder] = useState<string>()
  const [saving, setSaving] = useState(false)
  const name = draftName ?? item.name
  const order = draftOrder ?? String(item.sortOrder)
  const patch = {
    name: name.trim() !== item.name ? name.trim() : undefined,
    sortOrder: Number(order) !== item.sortOrder ? Number(order) : undefined,
  }
  const changed = patch.name !== undefined || patch.sortOrder !== undefined

  async function save() {
    setSaving(true)
    if (await onChange(patch)) {
      setName(undefined)
      setOrder(undefined)
    }
    setSaving(false)
  }

  return (
    <tr>
      <td><input className={styles.cellInput} aria-label={`${item.name} 이름`} value={name} maxLength={50} disabled={saving} onChange={(e) => setName(e.target.value === item.name ? undefined : e.target.value)} /></td>
      <td>{item.slug}</td>
      <td><input className={styles.cellInput} aria-label={`${item.name} 순서`} inputMode="numeric" value={order} disabled={saving} onChange={(e) => {
        const value = e.target.value.replace(/\D/g, '')
        setOrder(value === String(item.sortOrder) ? undefined : value)
      }} size={3} /></td>
      <td>{item.active ? <Tag kind="success">사용 중</Tag> : <Tag kind="neutral">꺼 둠</Tag>}</td>
      <td className={styles.actions}>
        <Button variant="secondary" disabled={!changed || !name.trim()} loading={saving} onClick={save}>저장</Button>
        {item.active ? <Button variant="ghost" onClick={onTurnOff}>꺼 두기</Button> : <Button variant="ghost" onClick={() => onChange({ active: true })}>다시 켜기</Button>}
      </td>
    </tr>
  )
}

// 회원이 글쓰기에서 보낸 도구 추가 요청
function ToolRequests() {
  const requests = useToolRequests()
  return (
    <section className={styles.card} aria-labelledby="tool-requests">
      <h2 id="tool-requests" className="text-headline">도구 추가 요청</h2>
      <InfiniteList
        query={requests}
        noun="도구 추가 요청"
        empty={<p className={styles.muted}>받은 요청이 없어요</p>}
        renderItem={(r) => (
          <li key={r.id} className={styles.row}>
            <span className="text-body-2-strong">{r.name}</span>
            <span className={styles.muted}>{[r.requesterNickname, stamp.format(new Date(r.createdAt))].filter(Boolean).join(', ')}</span>
          </li>
        )}
      />
    </section>
  )
}

// 위키 최근 수정과 문서 잠금
export function WikiPanel() {
  const recent = useWikiRecent()
  const [locking, setLocking] = useState<string | null>(null)
  return (
    <section className={styles.panel} aria-labelledby="admin-title">
      <h1 id="admin-title" className="text-title-2">위키 최근 수정</h1>
      <p className={styles.lead}>모든 문서의 최근 수정이에요. 바뀐 부분을 비교하고 되돌리거나, 잘못된 수정이 반복되면 문서를 잠가요.</p>
      <InfiniteList
        query={recent}
        noun="최근 수정"
        empty={<p className={styles.muted}>아직 고친 문서가 없어요</p>}
        renderItem={(r: Revision) => (
          <li key={r.id} className={styles.row}>
            <div>
              <Link to={wikiPath(r.slug)} className="text-body-2-strong">{r.title}</Link>
              <p className={styles.muted}>{r.revisionNo}판, {editorName(r.editor)}, {stamp.format(new Date(r.createdAt))}{r.summary ? `, ${r.summary}` : ''}</p>
            </div>
            <div className={styles.actions}>
              {r.revisionNo > 1 && <Link to={`${wikiPath(r.slug)}/history?from=${r.revisionNo - 1}&to=${r.revisionNo}`} className={styles.textLink}>비교와 되돌리기</Link>}
              <Button variant="ghost" onClick={() => setLocking(r.slug)} aria-label={`${r.title} 잠금 바꾸기`}>잠금</Button>
            </div>
          </li>
        )}
      />
      {locking && <LockDialog slug={locking} onClose={() => setLocking(null)} />}
    </section>
  )
}

function LockDialog({ slug, onClose }: { slug: string; onClose: () => void }) {
  const doc = useWikiDoc(slug)
  const queryClient = useQueryClient()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  if (!doc.data) {
    return (
      <Modal open title="문서 잠금" onClose={onClose} actions={<Button variant="secondary" data-autofocus onClick={onClose}>닫기</Button>}>
        {doc.isError ? <div role="alert"><p>문서를 불러오지 못했어요</p><Button variant="ghost" onClick={() => doc.refetch()}>다시 시도</Button></div> : <p role="status">문서를 불러오는 중이에요</p>}
      </Modal>
    )
  }
  const locked = doc.data.locked
  return (
    <ConfirmModal
      open
      kind={locked ? 'default' : 'destructive'}
      title={locked ? `${doc.data.title} 문서의 잠금을 풀까요?` : `${doc.data.title} 문서를 잠글까요?`}
      body={locked ? '회원이면 누구나 다시 고칠 수 있어요' : '운영자만 고칠 수 있게 돼요. 회원은 댓글로 고칠 내용을 남길 수 있어요'}
      confirmLabel={locked ? '잠금 풀기' : '잠그기'}
      loading={busy}
      onConfirm={async () => {
        setBusy(true)
        try {
          await lockWiki(slug, !locked)
          await queryClient.invalidateQueries({ queryKey: ['wiki', slug] })
          toast({ kind: 'success', message: locked ? '잠금을 풀었어요' : '문서를 잠갔어요' })
          onClose()
        } catch {
          toast({ kind: 'error', message: '바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요' })
          setBusy(false)
        }
      }}
      onCancel={onClose}
    />
  )
}

// 결과 없는 검색어. 많이 나온 순서
export function SearchLogsPanel() {
  const [days, setDays] = useState(30)
  const logs = useEmptySearches(days)
  return (
    <section className={styles.panel} aria-labelledby="admin-title">
      <h1 id="admin-title" className="text-title-2">결과 없는 검색어</h1>
      <p className={styles.lead}>찾는 사람은 있는데 글이나 위키 문서가 없는 검색어예요. 많이 나온 순서로 보여요.</p>
      <div className={styles.form}>
        <Select label="기간" value={String(days)} onChange={(e) => setDays(Number(e.target.value))} options={[7, 30, 90].map((d) => ({ value: String(d), label: `최근 ${d}일` }))} />
      </div>
      {logs.isPending ? <p className={styles.muted} role="status">불러오는 중이에요</p>
        : logs.isError ? <div role="alert"><p className={styles.error}>검색어를 불러오지 못했어요</p><Button variant="secondary" onClick={() => logs.refetch()}>다시 시도</Button></div>
          : logs.data.length === 0 ? <p className={styles.muted}>결과 없는 검색어가 없어요</p>
            : (
              <div className={styles.tableWrap}><table className={styles.table}>
                <thead><tr><th>검색어</th><th>횟수</th><th>마지막 검색</th></tr></thead>
                <tbody>
                  {logs.data.map((l) => (
                    <tr key={l.query}>
                      <td><Link to={`/search?q=${encodeURIComponent(l.query)}`}>{l.query}</Link></td>
                      <td>{l.count}번</td>
                      <td>{stamp.format(new Date(l.lastSearchedAt))}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
    </section>
  )
}

