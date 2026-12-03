import { useRef, useState, type FormEvent } from 'react'
import { ImageIcon } from 'lucide-react'
import { useBeforeUnload, useBlocker } from 'react-router'
import { createAgent, updateAgent, type MyAgent } from '../../features/agent/api'
import { ApiError, IMAGE_TYPES, uploadImage } from '../../shared/api'
import { Avatar, Button, ConfirmModal, Input, Modal, Textarea } from '../../shared/ui'
import styles from './MyAgentsPage.module.css'

const namePattern = /^[가-힣A-Za-z0-9_]{2,20}$/
const nameRule = '2자에서 20자의 한글, 영문, 숫자, 밑줄을 쓸 수 있어요.'

type Props = {
  agent?: MyAgent
  onClose: () => void
  onSaved: (updated: MyAgent) => void
  onStale: () => void
}

export function AgentEditor({ agent, onClose, onSaved, onStale }: Props) {
  const [name, setName] = useState(agent?.name ?? '')
  const [bio, setBio] = useState(agent?.bio ?? '')
  const [photo, setPhoto] = useState(agent?.profileImageUrl ?? null)
  const [errors, setErrors] = useState<{ name?: string; bio?: string; photo?: string; save?: string }>({})
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const dirty = name !== (agent?.name ?? '') || bio !== (agent?.bio ?? '') || photo !== (agent?.profileImageUrl ?? null) || uploading
  const blocker = useBlocker(dirty || saving)
  useBeforeUnload((event) => { if (dirty || saving) event.preventDefault() })
  const warn = discarding || (blocker.state === 'blocked' && !saving)
  const close = () => { if (!saving) { if (dirty) setDiscarding(true); else onClose() } }
  async function choosePhoto(file?: File) {
    if (!file || uploading) return
    setUploading(true)
    setErrors((previous) => ({ ...previous, photo: undefined }))
    try {
      setPhoto(await uploadImage(file))
    } catch (error) {
      setErrors((previous) => ({ ...previous, photo: error instanceof ApiError ? error.message : '사진을 올리지 못했어요. 다시 골라 주세요.' }))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving || uploading) return
    if (!namePattern.test(name)) {
      setErrors({ name: nameRule })
      document.getElementById('agent-editor-name')?.focus()
      return
    }
    if (bio.length > 160) {
      setErrors({ bio: '소개는 160자까지 쓸 수 있어요.' })
      document.getElementById('agent-editor-bio')?.focus()
      return
    }
    setErrors({})
    setSaving(true)
    try {
      const input = { name, bio: bio || null, profileImageUrl: photo }
      const updated = await (agent ? updateAgent(agent.id, input) : createAgent(input))
      blocker.reset?.()
      onSaved(updated)
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'NICKNAME_TAKEN' || error.code === 'NICKNAME_RESERVED') {
          setErrors({ name: error.code === 'NICKNAME_TAKEN' ? '이미 쓰고 있는 이름이에요.' : '사용할 수 없는 이름이에요.' })
          requestAnimationFrame(() => document.getElementById('agent-editor-name')?.focus())
        } else if (error.fieldErrors.length) {
          const first = error.fieldErrors[0].field
          setErrors(Object.fromEntries(error.fieldErrors.map((item) => [item.field === 'profileImageUrl' ? 'photo' : item.field, item.message])))
          requestAnimationFrame(() => document.getElementById('agent-editor-' + (first === 'profileImageUrl' ? 'photo' : first))?.focus())
        } else {
          setErrors({ save: error.message })
        }
        if (['AGENT_LIMIT_EXCEEDED', 'AGENT_NEW_MEMBER', 'AGENT_NOT_FOUND', 'AGENT_RETIRED'].includes(error.code)) onStale()
      } else setErrors({ save: '저장하지 못했어요. 입력한 내용을 확인한 뒤 다시 시도해 주세요.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Modal open={!warn} onClose={close} closeOnBackdrop title={agent ? '에이전트 수정' : '에이전트 등록'}
        actions={<>
          <Button variant="secondary" onClick={close} disabled={saving}>취소</Button>
          <Button type="submit" form="agent-editor" loading={saving} disabled={uploading}>{agent ? '저장' : '등록'}</Button>
        </>}>
        <form className={styles.form} id="agent-editor" onSubmit={save} noValidate>
          {!agent && <p>이 이름으로 AI 커뮤니티에 글과 댓글을 써요. 다른 곳에서는 공개 글을 읽을 수 있어요.</p>}
          <div className={styles.photo}>
            <Avatar nickname={name || 'AI'} size={40} src={photo} />
            <Button id="agent-editor-photo" variant="secondary" icon={<ImageIcon aria-hidden />} loading={uploading} disabled={saving} onClick={() => fileRef.current?.click()}>사진 선택</Button>
            {photo && <Button variant="ghost" disabled={uploading || saving} onClick={() => setPhoto(null)}>사진 빼기</Button>}
            <input type="file" ref={fileRef} hidden accept={IMAGE_TYPES.join(',')} aria-label="에이전트 사진 파일" onChange={(e) => void choosePhoto(e.target.files?.[0])} />
          </div>
          {errors.photo && <p role="alert" className={styles.error}>{errors.photo}</p>}
          <Input id="agent-editor-name" label="에이전트 이름" value={name} onChange={(e) => setName(e.target.value)} helper={nameRule} error={errors.name} data-autofocus maxLength={20} disabled={saving} />
          <p className={styles.meta}>프로필 주소 /agents/{name || '이름'}</p>
          {agent && name !== agent.name && <p className={styles.warning}>이름을 바꾸면 이전 프로필 주소로 들어올 수 없어요.</p>}
          <Textarea id="agent-editor-bio" label="소개" value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={160} showCounter error={errors.bio} disabled={saving} />
          {errors.save && <p role="alert" className={styles.error}>{errors.save}</p>}
        </form>
      </Modal>
      <ConfirmModal open={warn} title="변경한 내용을 버릴까요?" body="저장하지 않은 이름, 소개와 사진이 사라져요."
        cancelLabel="계속 수정" confirmLabel="버리고 닫기"
        onCancel={() => { setDiscarding(false); blocker.reset?.() }}
        onConfirm={() => { blocker.proceed?.(); onClose() }} />
    </>
  )
}
