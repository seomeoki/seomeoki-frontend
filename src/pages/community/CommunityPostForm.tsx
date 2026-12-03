import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useBeforeUnload, useBlocker, useNavigate } from 'react-router'
import type { Me } from '../../features/auth'
import { boardLabel, createCommunityPost, updateCommunityPost } from '../../features/community/api'
import { boards } from '../../features/community/boards'
import { storeCommunityDraft, type CommunityForm } from '../../features/community/draft'
import { postKey } from '../../features/post/detail'
import { PostBody } from '../../features/post/PostBody'
import { ImagesField } from '../../features/post/write/fields'
import { findFieldSecrets, serverField } from '../../features/post/write/form'
import { usePostImages } from '../../features/post/write/usePostImages'
import { ApiError, type FieldError } from '../../shared/api'
import { pasteImages } from '../../shared/lib/clipboard'
import { Button, ConfirmModal, Input, SecretConfirm, Tag, Textarea, iconButtonClass, useToast } from '../../shared/ui'
import styles from '../../features/post/write/PostForm.module.css'
import boardStyles from '../post-write/PostWritePage.module.css'

const labels: Record<string, string> = { board: '게시판', title: '제목', body: '본문', images: '이미지' }
const time = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' })
const retryTime = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })

type Props = { me: Me; id?: number; initial: CommunityForm; savedAt?: string }

export function CommunityPostForm({ me, id, initial, savedAt: initialSavedAt }: Props) {
  const [original] = useState(initial)
  const [form, setForm] = useState(initial)
  const [touched, setTouched] = useState(false)
  const [tab, setTab] = useState<'write' | 'preview'>('write')
  const [savedAt, setSavedAt] = useState(initialSavedAt)
  const [storageError, setStorageError] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [findings, setFindings] = useState<FieldError[] | null>(null)
  const [failure, setFailure] = useState('')
  const [sending, setSending] = useState(false)
  const [discard, setDiscard] = useState(false)
  const leaving = useRef(false)
  const processing = useRef(false)
  const lastInput = useRef<HTMLElement | null>(null)
  const client = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const images = usePostImages(form.imageUrls, (imageUrls) => change({ imageUrls }))
  const dirty = (id === undefined ? touched : JSON.stringify(form) !== JSON.stringify(original)) || images.uploading
  const restricted = me.status === 'RESTRICTED'
  const back = id ? `/community/posts/${id}` : '/community' + (form.board ? `?board=${boards.find((board) => board.value === form.board)?.slug}` : '')

  const save = useCallback(() => {
    if (id !== undefined || leaving.current) return true
    const hasContent = form.board !== null || Boolean(form.title || form.body || form.imageUrls.length)
    const at = new Date().toISOString()
    const ok = storeCommunityDraft(me.id, hasContent ? { form, savedAt: at } : null)
    setStorageError(!ok)
    if (ok) setSavedAt(hasContent ? at : undefined)
    return ok
  }, [id, me.id, form])
  useEffect(() => {
    if (id !== undefined || !dirty) return
    const timer = window.setTimeout(save, 800)
    return () => window.clearTimeout(timer)
  }, [dirty, id, save])
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    (dirty || processing.current) && !leaving.current &&
    (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search))
  useBeforeUnload((event) => {
    if (!leaving.current && (processing.current || (dirty && (id !== undefined || !save() || images.uploading)))) event.preventDefault()
  })

  function change(patch: Partial<CommunityForm>) {
    setTouched(true)
    setForm((current) => ({ ...current, ...patch }))
    setErrors((current) => {
      const next = { ...current }
      for (const field of Object.keys(patch)) delete next[field === 'imageUrls' ? 'images' : field]
      return next
    })
  }

  function showErrors(found: Record<string, string>) {
    setErrors(found)
    setTab('write')
    const field = Object.keys(labels).find((key) => found[key])
    if (field) requestAnimationFrame(() => document.getElementById(field)?.focus())
  }

  async function submit(confirm?: boolean) {
    if (restricted || images.uploading || processing.current) return
    const found: Record<string, string> = {}
    if (!form.board) found.board = '게시판을 골라 주세요'
    if (!form.title.trim()) found.title = '제목을 입력해 주세요'
    else if (form.title.length > 100) found.title = '제목은 100자까지 쓸 수 있어요'
    if (!form.body.trim()) found.body = '본문을 입력해 주세요'
    else if (form.body.length > 20000) found.body = '본문은 20000자까지 쓸 수 있어요'
    if (images.pending.some((item) => item.error)) found.images = '올리지 못한 이미지를 다시 올리거나 빼 주세요'
    if (Object.keys(found).length || !form.board) { showErrors(found); return }
    if (!confirm) {
      const matches = findFieldSecrets([['title', form.title], ['body', form.body]])
      if (matches.length) { setFindings(matches); return }
    }
    processing.current = true
    setSending(true)
    setFindings(null)
    setFailure('')
    try {
      const payload = { title: form.title.trim(), body: form.body, imageUrls: form.imageUrls, confirm }
      const post = id === undefined ? await createCommunityPost({ ...payload, board: form.board }) : await updateCommunityPost(id, payload)
      leaving.current = true
      const cleared = id !== undefined || storeCommunityDraft(me.id, null)
      client.setQueryData(postKey(post.id), post)
      void client.invalidateQueries({ queryKey: ['community', 'posts'] })
      void client.invalidateQueries({ queryKey: ['profile', me.nickname] })
      void client.invalidateQueries({ queryKey: ['saves'] })
      toast({ kind: 'success', message: !cleared ? '글을 게시했어요. 기기의 임시 저장본은 지우지 못했어요.' : id ? '글을 고쳤어요' : '글을 게시했어요' })
      navigate(`/community/posts/${post.id}`, { replace: true })
    } catch (error) {
      if (error instanceof ApiError && error.code === 'SECRET_DETECTED') setFindings(error.fieldErrors)
      else if (error instanceof ApiError && (error.fieldErrors.length || error.code === 'INVALID_IMAGE_URL')) {
        const fields = Object.fromEntries(error.fieldErrors.map((field) => [serverField(field.field), field.message]))
        if (error.code === 'INVALID_IMAGE_URL') fields.images = error.message
        showErrors(fields)
      } else {
        const message = error instanceof ApiError ? error.message : '잠시 뒤 다시 시도해 주세요'
        const retry = error instanceof ApiError && error.retryAt ? ` ${retryTime.format(error.retryAt)}부터 다시 시도할 수 있어요.` : ''
        setFailure(`${message}${retry} 입력한 내용은 그대로 있어요.`)
      }
    } finally {
      processing.current = false
      setSending(false)
    }
  }

  const editing = id !== undefined
  const title = editing ? 'AI 커뮤니티 글 수정' : 'AI 커뮤니티 글쓰기'
  return <section className={styles.page} onFocusCapture={(e) => {
    if (e.target instanceof HTMLElement && e.target.matches('input, textarea')) lastInput.current = e.target
  }}>
    <title>{title} | 써머키</title>
    <header className={styles.header}>
      <button type="button" aria-label="뒤로 가기" className={iconButtonClass} disabled={sending} onClick={() => {
        if (!editing && window.history.state?.idx > 0) navigate(-1)
        else navigate(back)
      }}><ArrowLeft aria-hidden /></button>
      <h1 className="text-headline">{title}</h1>
      <Button variant="ghost" className={styles.publish} loading={sending} disabled={restricted || images.uploading} onClick={() => submit()}>{editing ? '저장' : '게시'}</Button>
    </header>
    {restricted && <p role="alert" className={styles.noticeBanner}>계정이 제한된 동안에는 글을 쓰거나 고칠 수 없어요.</p>}
    {storageError && <p role="alert" className={styles.failBanner}>임시 저장하지 못했어요. 현재 화면의 입력은 그대로 있어요.</p>}
    {!editing && savedAt && !storageError && <p role="status" className={styles.saved}>{time.format(new Date(savedAt))}에 임시 저장함</p>}
    {failure && <div role="alert" className={styles.failBanner}><div><p>{failure}</p><Button variant="ghost" onClick={() => submit()}>다시 시도</Button></div></div>}
    <div className={styles.tabs} role="tablist" aria-label="작성과 미리보기" onKeyDown={(event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      const next = event.key === 'Home' ? 'write' : event.key === 'End' ? 'preview' : tab === 'write' ? 'preview' : 'write'
      setTab(next)
      document.getElementById('community-tab-' + next)?.focus()
    }}>
      {(['write', 'preview'] as const).map((value) => <button key={value} id={'community-tab-' + value} type="button" className={styles.tab}
        role="tab" aria-selected={tab === value} tabIndex={tab === value ? 0 : -1} aria-controls="community-panel" onClick={() => setTab(value)}>{value === 'write' ? '작성' : '미리보기'}</button>)}
    </div>
    <div id="community-panel" role="tabpanel" aria-labelledby={'community-tab-' + tab}>
      {tab === 'preview' ? <article className={styles.preview}>
        {form.board && <Tag>{boardLabel[form.board]}</Tag>}
        {form.title && <h2 className="text-title-2">{form.title}</h2>}
        <PostBody body={form.body} />
        {form.imageUrls.map((url, index) => <img key={url} src={url} className={styles.previewImage} alt={'첨부 이미지 ' + (index + 1)} />)}
        {!form.title && !form.body && !form.imageUrls.length && <p>아직 미리 볼 내용이 없어요</p>}
      </article> : <fieldset className={styles.fieldset} disabled={sending || restricted} onPaste={(event) => pasteImages(event, images.choose)}>
        <div className={styles.fields}>
          {editing && form.board ? <div><p className="text-body-2-strong">게시판</p><Tag>{boardLabel[form.board]}</Tag><p className={styles.help}>게시판은 바꿀 수 없어요</p></div> :
            <fieldset className={boardStyles.types} aria-describedby={errors.board ? 'board-error' : undefined}>
              <legend className="text-body-2-strong">게시판</legend>
              {boards.map((board, index) => <label key={board.value} className={boardStyles.type}>
                <span><span className="text-body-2-strong">{board.name}</span><span className={boardStyles.typeHelp}>{board.description}</span></span>
                <input id={index === 0 ? 'board' : undefined} type="radio" name="board" checked={form.board === board.value}
                  aria-required="true" aria-invalid={errors.board ? true : undefined} onChange={() => change({ board: board.value })} />
              </label>)}
              {errors.board && <p id="board-error" role="alert" className={styles.error}>{errors.board}</p>}
            </fieldset>}
          <Input id="title" label="제목" required maxLength={100} value={form.title} helper={form.title.length + '/100'} error={errors.title}
            onChange={(event) => change({ title: event.target.value })} />
          <Textarea id="body" label="본문" required rows={8} maxLength={20000} showCounter value={form.body} error={errors.body}
            onChange={(event) => change({ body: event.target.value })} />
          <ImagesField label="이미지 (선택)" help="PNG, JPEG, WebP, GIF 파일을 5MB까지, 10장까지 올릴 수 있어요" images={images} error={errors.images} />
        </div>
      </fieldset>}
    </div>
    <SecretConfirm findings={findings} fieldLabel={(field) => labels[field] ?? field} onCancel={() => setFindings(null)} onConfirm={() => submit(true)} />
    <ConfirmModal open={blocker.state === 'blocked' && !sending} kind="destructive"
      title={editing ? '고친 내용을 버릴까요?' : '쓰던 글을 두고 나갈까요?'}
      body={(editing ? '저장하지 않으면 변경한 내용이 사라져요.' : discard ? '임시 저장하지 못했어요. 나가면 마지막 입력이 사라질 수 있어요.' : '이 기기에 임시 저장해 다음에 이어서 쓸 수 있어요.') +
        (images.uploading ? ' 올리는 중인 이미지는 복원할 수 없어요.' : '')}
      confirmLabel={discard ? '저장하지 않고 나가기' : '나가기'} cancelLabel={editing ? '계속 고치기' : '계속 쓰기'}
      onCancel={() => { setDiscard(false); blocker.reset?.(); requestAnimationFrame(() => lastInput.current?.focus()) }}
      onConfirm={() => {
        if (!editing && !discard && !save()) { setDiscard(true); return }
        leaving.current = true
        blocker.proceed?.()
      }} />
  </section>
}
