import { useRef, useState } from 'react'
import { ImageIcon, Plus, TriangleAlert, X } from 'lucide-react'
import { useBeforeUnload, useBlocker } from 'react-router'
import { ApiError, IMAGE_TYPES, uploadImage, type FieldError } from '../../shared/api'
import { pasteImages } from '../../shared/lib/clipboard'
import { Button, ConfirmModal, Modal, Radio, SecretConfirm, Select, Textarea } from '../../shared/ui'
import { useTools } from '../topic/api'
import type { Tried, TriedInput } from './tried'
import styles from './TriedModal.module.css'

const NOTE_MAX = 500

type Props = {
  open: boolean
  recipeTitle: string
  // 고칠 때 넘긴다
  initial?: Tried
  onClose: () => void
  onSubmit: (input: TriedInput, confirm?: boolean) => Promise<void>
}

// 써봤어요 남기기와 고치기. 성공 여부만 꼭 고른다
export function TriedModal({ open, recipeTitle, initial, onClose, onSubmit }: Props) {
  const { data: tools } = useTools()
  const [success, setSuccess] = useState<boolean | null>(initial?.success ?? null)
  const [toolId, setToolId] = useState<number | null>(initial?.toolId ?? null)
  const [note, setNote] = useState(initial?.note ?? '')
  const [imageUrl, setImageUrl] = useState<string | null>(initial?.imageUrl ?? null)
  const [fileName, setFileName] = useState<string>()
  const [uploading, setUploading] = useState(false)
  const [errors, setErrors] = useState<{ success?: string; note?: string; image?: string; send?: string }>({})
  const [secret, setSecret] = useState<FieldError[] | null>(null)
  const [sending, setSending] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const dirty = initial
    ? success !== initial.success || toolId !== initial.toolId || note !== (initial.note ?? '') || imageUrl !== initial.imageUrl
    : success !== null || toolId !== null || note.trim() !== '' || imageUrl !== null

  const unsaved = open && !sending && (uploading || dirty)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => unsaved &&
    (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search))
  const showClose = confirmClose || blocker.state === 'blocked'

  useBeforeUnload((event) => {
    if (unsaved) event.preventDefault()
  })

  function requestClose() {
    if (unsaved) setConfirmClose(true)
    else onClose()
  }

  async function choose(file?: File) {
    if (!file || uploading || sending) return
    setErrors((current) => ({ ...current, image: undefined }))
    setUploading(true)
    setFileName(file.name)
    try {
      setImageUrl(await uploadImage(file))
    } catch (error) {
      setErrors((current) => ({ ...current, image: error instanceof ApiError ? error.message : '이미지를 올리지 못했어요' }))
      setFileName(undefined)
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function submit(confirm?: boolean) {
    if (success === null) {
      setErrors({ success: '됐는지 안 됐는지 골라 주세요' })
      document.querySelector<HTMLInputElement>('input[name="tried-success"]')?.focus()
      return
    }
    if (note.length > NOTE_MAX) {
      setErrors({ note: '한마디는 500자까지 적을 수 있어요' })
      document.getElementById('tried-note')?.focus()
      return
    }
    setSending(true)
    setErrors({})
    setSecret(null)
    try {
      await onSubmit({ success, toolId, note, imageUrl }, confirm)
    } catch (error) {
      if (error instanceof ApiError && error.code === 'SECRET_DETECTED') setSecret(error.fieldErrors)
      else if (error instanceof ApiError && error.code === 'CANNOT_TRY_OWN') setErrors({ send: '내 레시피에는 써봤어요를 남길 수 없어요' })
      else if (error instanceof ApiError && error.status === 401) setErrors({ send: '로그인이 풀렸어요. 다시 로그인해 주세요' })
      else setErrors({ send: '보내지 못했어요. 입력한 내용은 그대로 있어요' })
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <Modal
        open={open && !showClose && secret === null}
        onClose={requestClose}
        title={initial ? '써봤어요 고치기' : '써봤어요 남기기'}
        className={styles.modal}
        onPaste={(event) => pasteImages(event, (files) => {
          if (sending || uploading) return
          if (files.length > 1 || imageUrl) {
            setErrors((current) => ({ ...current, image: imageUrl ? '다른 이미지를 넣으려면 기존 이미지를 빼 주세요' : '결과 이미지는 한 장씩 붙여넣어 주세요' }))
            return
          }
          void choose(files[0])
        })}
        actions={
          <>
            <Button variant="secondary" onClick={requestClose}>취소</Button>
            <Button onClick={() => submit()} loading={sending} disabled={uploading}>{initial ? '저장' : '남기기'}</Button>
          </>
        }
      >
        <p className={styles.recipe}>{recipeTitle}</p>
        <fieldset className={styles.choices} aria-describedby={errors.success ? 'tried-success-error' : undefined}>
          <legend className={styles.legend}>해 보니 어땠나요</legend>
          <div className={styles.choiceRow}>
            <Radio name="tried-success" label="됐어요" checked={success === true} invalid={Boolean(errors.success)} onChange={() => { setSuccess(true); setErrors({}) }} data-autofocus />
            <Radio name="tried-success" label="잘 안 됐어요" checked={success === false} invalid={Boolean(errors.success)} onChange={() => { setSuccess(false); setErrors({}) }} />
          </div>
          {errors.success && <p id="tried-success-error" className={styles.error} role="alert"><TriangleAlert aria-hidden />{errors.success}</p>}
        </fieldset>
        <Select
          label="사용한 도구 (선택)"
          options={[{ value: '', label: '고르지 않음' }, ...(tools ?? []).map((t) => ({ value: String(t.id), label: t.name }))]}
          value={toolId === null ? '' : String(toolId)}
          onChange={(e) => setToolId(e.target.value ? Number(e.target.value) : null)}
        />
        <Textarea
          id="tried-note"
          label={success === false ? '어디서 막혔나요 (선택)' : '한마디 (선택)'}
          helper={success === false ? '어떤 결과가 나왔는지 적어 주면 작성자가 고칠 때 도움이 돼요' : '다른 사람이 따라 할 때 도움이 되는 점을 적어 주세요'}
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            if (errors.note) setErrors({ ...errors, note: undefined })
          }}
          error={errors.note}
          maxLength={NOTE_MAX}
          showCounter
          rows={3}
        />
        <div className={styles.image}>
          <p className={styles.legend}>결과 이미지 (선택)</p>
          {imageUrl ? (
            <div className={styles.preview}>
              <img src={imageUrl} alt="올린 결과 이미지" />
              <span>{fileName ?? '올린 이미지'}</span>
              <button type="button" className={styles.remove} aria-label="결과 이미지 빼기" onClick={() => { setImageUrl(null); setFileName(undefined); setErrors((current) => ({ ...current, image: undefined })) }}><X aria-hidden /></button>
            </div>
          ) : (
            <div className={styles.drop}>
              <ImageIcon aria-hidden />
              <span>
                <span className="text-body-2-strong">결과 이미지 추가</span>
                <span className={styles.hint}>복사한 이미지를 붙여넣을 수 있어요. PNG, JPEG, WebP, GIF 파일 5MB까지</span>
              </span>
              <Button variant="secondary" icon={<Plus aria-hidden />} loading={uploading} onClick={() => fileRef.current?.click()}>
                {uploading ? '올리는 중' : '파일 고르기'}
              </Button>
              <input ref={fileRef} type="file" hidden accept={IMAGE_TYPES.join(',')} aria-label="결과 이미지 파일" onChange={(e) => choose(e.target.files?.[0])} />
            </div>
          )}
          {errors.image && <p className={styles.error} role="alert"><TriangleAlert aria-hidden />{errors.image}</p>}
        </div>
        {errors.send && <p className={styles.error} role="alert"><TriangleAlert aria-hidden />{errors.send}</p>}
      </Modal>
      <ConfirmModal
        open={showClose}
        title="써봤어요 남기기를 그만둘까요?"
        body={uploading
          ? '지금 그만두면 올리는 중인 이미지는 복구할 수 없어요. 입력한 후기도 저장되지 않아요.'
          : '변경한 내용과 새로 넣은 이미지를 저장하지 않고 닫아요.'}
        cancelLabel="계속 쓰기"
        confirmLabel="그만두기"
        onConfirm={() => {
          blocker.proceed?.()
          onClose()
        }}
        onCancel={() => {
          setConfirmClose(false)
          blocker.reset?.()
        }}
      />
      <SecretConfirm findings={showClose ? null : secret} onConfirm={() => submit(true)} onCancel={() => setSecret(null)} />
    </>
  )
}
