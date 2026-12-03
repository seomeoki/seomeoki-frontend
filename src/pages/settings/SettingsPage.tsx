import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ImageIcon, TriangleAlert } from 'lucide-react'
import { Link, useBeforeUnload, useBlocker, useNavigate, useSearchParams } from 'react-router'
import { LoginRequired, LogoutButton, meQueryKey, useMe } from '../../features/auth'
import { communityEnabled } from '../../features/community/boards'
import { useTools, useTopics } from '../../features/topic/api'
import { updateProfile, useProfile, type Profile } from '../../features/user'
import { Withdraw } from '../../features/user/Withdraw'
import { ApiError, IMAGE_TYPES, uploadImage } from '../../shared/api'
import { pasteImages } from '../../shared/lib/clipboard'
import { Avatar, Button, Chip, ConfirmModal, Input, Textarea, iconButtonClass, useToast } from '../../shared/ui'
import styles from './SettingsPage.module.css'

const NICKNAME = /^[가-힣A-Za-z0-9_]{2,20}$/
const NICKNAME_RULE = '2자에서 20자의 한글, 영문, 숫자, 밑줄만 쓸 수 있어요'
// API 명세의 소개 최대 길이
const BIO_MAX = 300
const TOOLS_MAX = 20
const retryTime = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })

export default function SettingsPage() {
  const { data: me, isPending } = useMe()
  const profile = useProfile(me?.nickname ?? '')
  const [params, setParams] = useSearchParams()

  if (isPending || (me && profile.isPending)) return <p className={styles.status} role="status">불러오는 중이에요</p>
  if (!me?.nickname) return <LoginRequired title="로그인한 뒤에 볼 수 있어요" description="프로필을 고치거나 로그아웃할 수 있는 곳이에요" />
  if (!profile.data) {
    return (
      <div className={styles.status} role="alert">
        <p className="text-headline">프로필을 불러오지 못했어요</p>
        <Button variant="secondary" onClick={() => profile.refetch()}>다시 시도</Button>
      </div>
    )
  }
  // 탈퇴는 설정 안의 흐름이라 주소의 쿼리로 연다
  if (params.get('step') === 'withdraw') return <Withdraw key={me.id} userId={me.id} onCancel={() => setParams({})} />
  // 저장해 닉네임이 바뀌면 새 값으로 처음부터 그린다
  return <ProfileForm key={profile.data.nickname} profile={profile.data} />
}

function ProfileForm({ profile }: { profile: Profile }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const { data: tools } = useTools()
  const { data: topics } = useTopics()
  const [nickname, setNickname] = useState(profile.nickname)
  const [bio, setBio] = useState(profile.bio ?? '')
  const [toolIds, setToolIds] = useState(profile.tools.map((t) => t.id))
  const [topicIds, setTopicIds] = useState(profile.topics.map((t) => t.id))
  const [imageUrl, setImageUrl] = useState(profile.profileImageUrl)
  const [errors, setErrors] = useState<{ nickname?: string; bio?: string; tools?: string; topics?: string }>({})
  const [saveError, setSaveError] = useState<string>()
  const [photoError, setPhotoError] = useState<string>()
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  // 저장이나 로그아웃 뒤의 이동은 막지 않는다
  const leaving = useRef(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const profilePath = `/users/${encodeURIComponent(profile.nickname)}`

  const sameTools = toolIds.length === profile.tools.length && profile.tools.every((t) => toolIds.includes(t.id))
  const sameTopics = topicIds.length === profile.topics.length && profile.topics.every((t) => topicIds.includes(t.id))
  const dirty = uploading || nickname !== profile.nickname || bio !== (profile.bio ?? '') || imageUrl !== profile.profileImageUrl || !sameTools || !sameTopics

  // 저장하지 않은 입력이 있으면 화면 이동과 탭 닫기를 막는다
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !leaving.current &&
    (currentLocation.pathname !== nextLocation.pathname || new URLSearchParams(nextLocation.search).get('step') === 'withdraw'))
  useBeforeUnload((event) => {
    if (dirty && !leaving.current) event.preventDefault()
  })

  function toggleTool(id: number) {
    if (toolIds.includes(id)) {
      setToolIds(toolIds.filter((x) => x !== id))
      setErrors({ ...errors, tools: undefined })
    } else if (toolIds.length >= TOOLS_MAX) {
      setErrors({ ...errors, tools: `도구는 ${TOOLS_MAX}개까지 고를 수 있어요` })
    } else {
      setToolIds([...toolIds, id])
    }
  }

  async function choosePhoto(file?: File) {
    if (!file || uploading || saving) return
    setPhotoError(undefined)
    setUploading(true)
    try {
      setImageUrl(await uploadImage(file))
    } catch (error) {
      if (error instanceof ApiError && error.status === 429) {
        const retry = error.retryAt ? `${retryTime.format(error.retryAt)}부터 다시 올릴 수 있어요.` : '잠시 뒤 다시 올려 주세요.'
        setPhotoError(`사진 업로드 횟수 제한에 도달했어요. ${retry} 바꾼 닉네임과 소개는 지금 저장할 수 있어요.`)
      } else {
        setPhotoError(error instanceof ApiError ? error.message : '사진을 올리지 못했어요')
      }
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function save() {
    const next = {
      nickname: NICKNAME.test(nickname) ? undefined : `닉네임은 ${NICKNAME_RULE}`,
      bio: bio.length > BIO_MAX ? `소개는 ${BIO_MAX}자까지 적을 수 있어요` : undefined,
    }
    setErrors(next)
    if (next.nickname || next.bio) {
      document.getElementById(next.nickname ? 'settings-nickname' : 'settings-bio')?.focus()
      return
    }
    setSaving(true)
    setSaveError(undefined)
    try {
      const updated = await updateProfile({ nickname, bio, profileImageUrl: imageUrl ?? '', toolIds, topicIds })
      leaving.current = true
      queryClient.setQueryData(['profile', updated.nickname], updated)
      await queryClient.invalidateQueries({ queryKey: meQueryKey })
      toast({ kind: 'success', message: '프로필을 저장했어요' })
      navigate(`/users/${encodeURIComponent(updated.nickname)}`)
    } catch (error) {
      if (error instanceof ApiError && (error.code === 'NICKNAME_TAKEN' || error.code === 'NICKNAME_RESERVED')) {
        setErrors({ nickname: '이미 다른 사람이 쓰는 닉네임이에요. 다른 이름을 적어 주세요' })
        document.getElementById('settings-nickname')?.focus()
      } else if (error instanceof ApiError && error.fieldErrors.length) {
        const byField = Object.fromEntries(error.fieldErrors.map((f) => [f.field, f.message]))
        setErrors({ nickname: byField.nickname, bio: byField.bio, tools: byField.toolIds, topics: byField.topicIds })
      } else {
        setSaveError(error instanceof ApiError && error.status === 403 ? '지금은 프로필을 고칠 수 없는 상태예요' : '저장하지 못했어요. 입력한 내용은 그대로 있어요')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={styles.page}>
      <title>프로필 편집 | 써머키</title>
      <header className={styles.header}>
        <Link to={profilePath} className={iconButtonClass} aria-label="내 프로필로 돌아가기">
          <ArrowLeft aria-hidden />
        </Link>
        <h1 className="text-headline">프로필 편집</h1>
        <Button variant="ghost" className={styles.save} loading={saving} disabled={uploading} onClick={save}>저장</Button>
      </header>

      {saveError && (
        <div className={styles.banner} role="alert">
          <TriangleAlert aria-hidden />
          <p>{saveError}</p>
          <Button variant="ghost" disabled={uploading || saving} onClick={save}>다시 시도</Button>
        </div>
      )}

      <div className={styles.photo} role="group" aria-label="프로필 사진" tabIndex={-1} onPaste={(event) => pasteImages(event, (files) => {
        if (uploading || saving) return
        if (files.length > 1) {
          setPhotoError('프로필 사진은 한 장씩 붙여넣어 주세요')
          return
        }
        void choosePhoto(files[0])
      })}>
        <Avatar nickname={nickname || profile.nickname} src={imageUrl} size={64} />
        <div className={styles.photoText}>
          <Button variant="secondary" icon={<ImageIcon aria-hidden />} loading={uploading} disabled={saving} aria-describedby="photo-help" onClick={() => fileRef.current?.click()}>
            {uploading ? '사진 올리는 중' : photoError ? '사진 다시 고르기' : '사진 바꾸기'}
          </Button>
          <p id="photo-help" className={styles.hint}>이 영역에 복사한 사진을 붙여넣을 수 있어요. 정사각형 사진이 잘 보여요. 최대 5MB</p>
          <input ref={fileRef} type="file" accept={IMAGE_TYPES.join(',')} hidden onChange={(e) => choosePhoto(e.target.files?.[0])} aria-label="프로필 사진 파일" />
        </div>
      </div>
      {photoError && (
        <div className={styles.photoError} role="alert">
          <TriangleAlert aria-hidden />
          <div>
            <p className="text-body-2-strong">사진을 올리지 못했어요</p>
            <p>{photoError}</p>
          </div>
        </div>
      )}

      <Input id="settings-nickname" label="닉네임" value={nickname} onChange={(e) => setNickname(e.target.value.trim())} helper={NICKNAME_RULE} error={errors.nickname} maxLength={20} />
      <Textarea id="settings-bio" label="소개" value={bio} onChange={(e) => setBio(e.target.value)} error={errors.bio} maxLength={BIO_MAX} showCounter rows={2} />

      <fieldset className={styles.tools}>
        <legend className={styles.legend}>주로 쓰는 도구</legend>
        <div className={styles.chips}>
          {tools?.map((tool) => <Chip key={tool.id} selected={toolIds.includes(tool.id)} onClick={() => toggleTool(tool.id)}>{tool.name}</Chip>)}
        </div>
        <p className={errors.tools ? styles.toolsError : styles.hint} aria-live="polite">{errors.tools ?? `프로필에 글자 태그로 보여요. 최대 ${TOOLS_MAX}개`}</p>
      </fieldset>

      <fieldset className={styles.tools}>
        <legend className={styles.legend}>관심 주제</legend>
        <div className={styles.chips}>
          {topics?.map((topic) => (
            <Chip key={topic.id} selected={topicIds.includes(topic.id)} onClick={() => setTopicIds(topicIds.includes(topic.id) ? topicIds.filter((x) => x !== topic.id) : [...topicIds, topic.id])}>{topic.name}</Chip>
          ))}
        </div>
        <p className={errors.topics ? styles.toolsError : styles.hint} aria-live="polite">{errors.topics ?? '고른 주제의 글과 사람이 먼저 보여요'}</p>
      </fieldset>

      <section className={styles.account} aria-labelledby="account-title">
        <h2 id="account-title" className="text-headline">계정</h2>
        {communityEnabled() && <Link to="/settings/agents" className={styles.withdraw}>내 에이전트</Link>}
        <LogoutButton onLeave={() => (leaving.current = true)} />
        <Link to="/settings?step=withdraw" className={styles.withdraw}>탈퇴하기</Link>
      </section>

      <ConfirmModal
        open={blocker.state === 'blocked'}
        kind="destructive"
        title="수정한 내용을 버릴까요?"
        body={uploading ? '지금 나가면 올리는 중인 프로필 사진은 복구할 수 없어요. 다른 수정 내용도 사라져요' : '저장하지 않고 나가면 바꾼 내용이 사라져요'}
        cancelLabel="계속 수정"
        confirmLabel="버리고 나가기"
        onConfirm={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      />
    </section>
  )
}
