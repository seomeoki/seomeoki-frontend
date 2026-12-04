import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Bell, Check, TriangleAlert } from 'lucide-react'
import { useBeforeUnload, useBlocker, useNavigate } from 'react-router'
import { ApiError, type FieldError as ServerFieldError } from '../../../shared/api'
import { PostBody } from '../PostBody'
import { copyText, pasteImages } from '../../../shared/lib/clipboard'
import { Button, ConfirmModal, Input, SecretConfirm, Select, Tag, Textarea, iconButtonClass, useToast } from '../../../shared/ui'
import type { Me } from '../../auth'
import { RecipeView } from '../../recipe/RecipeView'
import { useTools, useTopics } from '../../topic/api'
import { useSavedPosts, useUserTried } from '../../user'
import { devStageLabel, postKey, type DevStage, type Recipe } from '../detail'
import { difficultyLabel, postTypeLabel, type Difficulty, type PostType } from '../types'
import {
  FIELD_ORDER, LIMITS, clearDraft, createPost, fieldLabel, findSecrets, isBlank, modelErrors, postBody, saveDraft, serverField, updatePost, validate,
  type FormErrors, type OptionalPostField, type PostForm as Form, type RecipeFields,
} from './form'
import { ImagesField, PromptField, StepsField, TagInput, ToolsField } from './fields'
import { usePostImages } from './usePostImages'
import { SourceRecipeField } from './SourceRecipeField'
import styles from './PostForm.module.css'

const writeTitle: Record<PostType, string> = { STORY: '자유 글 쓰기', TIP: '팁 쓰기', RECIPE: '레시피 쓰기', QUESTION: '질문하기', RESULT: '결과물 올리기' }
const objectLabel: Record<PostType, string> = { STORY: '자유 글을', TIP: '팁을', RECIPE: '레시피를', QUESTION: '질문을', RESULT: '결과물을' }

type Props = {
  me: Me
  initial: Form
  // 수정이면 글 번호
  postId?: number
  savedAt?: string
  onBack: () => void
}

const time = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' })

// 글쓰기와 글 수정이 함께 쓰는 양식
export function PostForm({ me, initial, postId, savedAt: initialSavedAt, onBack }: Props) {
  const editing = postId !== undefined
  const { data: topics = [] } = useTopics()
  const { data: tools = [] } = useTools()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [form, setForm] = useState(initial)
  const [touched, setTouched] = useState(false)
  const [tab, setTab] = useState<'write' | 'preview'>('write')
  const [errors, setErrors] = useState<FormErrors>({})
  const [banner, setBanner] = useState<{ kind: 'fail' | 'notice'; title: string; text: string }>()
  const [secret, setSecret] = useState<ServerFieldError[] | null>(null)
  const [sending, setSending] = useState(false)
  const [savedAt, setSavedAt] = useState(initialSavedAt)
  const [backRequested, setBackRequested] = useState(false)
  const [discardRequested, setDiscardRequested] = useState(false)
  const [storageFailed, setStorageFailed] = useState(false)
  const hadDraft = useRef(Boolean(initialSavedAt))
  const lastInput = useRef<HTMLElement | null>(null)
  const leaving = useRef(false)
  const resend = useRef(new Set<OptionalPostField>())
  const t = form.type
  const r = form.recipe
  const devTopic = topics.find((x) => x.id === form.topicId)?.slug === 'development'
  const images = usePostImages(form.imageUrls, (imageUrls) => set({ imageUrls }))
  const dirty = images.uploading || (editing ? JSON.stringify(form) !== JSON.stringify(initial) : touched)

  const persist = useCallback(() => {
    if (editing || leaving.current) return true
    if (isBlank(form)) {
      if (!hadDraft.current) return true
      const cleared = clearDraft(me.id, form.type)
      setStorageFailed(!cleared)
      if (cleared) {
        hadDraft.current = false
        setSavedAt(undefined)
      }
      return cleared
    }
    const at = saveDraft(me.id, form)
    setStorageFailed(at === null)
    if (at) {
      hadDraft.current = true
      setSavedAt(at)
    }
    return at !== null
  }, [form, editing, me.id])

  useEffect(() => {
    if (editing || !touched) return
    const timer = setTimeout(persist, 1000)
    return () => clearTimeout(timer)
  }, [editing, touched, persist])

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !leaving.current &&
    (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search))
  useBeforeUnload((event) => {
    if (dirty && !leaving.current && (editing || !persist() || images.uploading)) event.preventDefault()
  })

  function leave() {
    if (!editing && !discardRequested && !persist()) {
      setDiscardRequested(true)
      return
    }
    leaving.current = true
    if (blocker.state === 'blocked') blocker.proceed()
    else onBack()
  }

  function stay() {
    setBackRequested(false)
    setDiscardRequested(false)
    blocker.reset?.()
    requestAnimationFrame(() => lastInput.current?.focus({ preventScroll: true }))
  }

  function set(patch: Partial<Form>) {
    setTouched(true)
    setForm((f) => ({ ...f, ...patch }))
    setErrors((e) => {
      const next = { ...e }
      for (const key of Object.keys(patch)) delete next[key === 'topicId' ? 'topic' : key === 'imageUrls' ? 'images' : key]
      if (patch.tools && Object.keys(e).some((key) => key.startsWith('model-'))) {
        for (const key of Object.keys(e)) if (key.startsWith('model-')) delete next[key]
        Object.assign(next, modelErrors(patch.tools))
      }
      return next
    })
  }

  const setRecipe = (patch: Partial<RecipeFields>) => {
    setTouched(true)
    setForm((f) => ({ ...f, recipe: { ...f.recipe, ...patch } }))
    setErrors((e) => {
      const next = { ...e }
      for (const key of Object.keys(patch)) delete next[key]
      return next
    })
  }

  function focusFirst(found: FormErrors) {
    const first = FIELD_ORDER.find((key) => found[key]) ?? Object.keys(found)[0]
    if (!first) return
    setTab('write')
    requestAnimationFrame(() => document.getElementById(first)?.focus())
  }

  async function submit(confirm?: boolean) {
    if (images.uploading || sending) return
    const found = validate(form)
    setErrors(found)
    setBanner(undefined)
    if (Object.keys(found).length) {
      focusFirst(found)
      return
    }
    if (!confirm) {
      const local = findSecrets(form)
      if (local.length) {
        setSecret(local)
        return
      }
    }
    setSecret(null)
    setSending(true)
    try {
      const saved = editing ? await updatePost(postId, form, initial, devTopic, resend.current, confirm) : await createPost(form, devTopic, confirm)
      leaving.current = true
      if (!editing) clearDraft(me.id, t)
      queryClient.setQueryData(postKey(saved.id), saved)
      queryClient.invalidateQueries({ queryKey: ['posts'] })
      queryClient.invalidateQueries({ queryKey: ['profile'] })
      queryClient.invalidateQueries({ queryKey: ['topic'] })
      navigate(`/posts/${saved.id}`, { replace: !editing })
      toast(editing
        ? { kind: 'success', message: '글을 고쳤어요' }
        : { kind: 'success', message: `${objectLabel[t]} 게시했어요`, action: { label: '링크 복사', onClick: () => copyText(`${window.location.origin}/posts/${saved.id}`).catch(() => {}) } })
    } catch (error) {
      handleError(error)
    } finally {
      setSending(false)
    }
  }

  function handleError(error: unknown) {
    if (!(error instanceof ApiError)) {
      setBanner({ kind: 'fail', title: editing ? '저장하지 못했어요' : '게시하지 못했어요', text: '입력한 내용은 그대로 있어요. 잠시 뒤 다시 시도해 주세요' })
      return
    }
    if (error.code === 'SECRET_DETECTED') {
      setSecret(error.fieldErrors.map((f) => ({ field: serverField(f.field), message: f.message })))
      return
    }
    if (error.code === 'NEW_MEMBER_POST_LIMIT') {
      setBanner({ kind: 'notice', title: '새 회원은 하루에 글 3개까지 쓸 수 있어요', text: `${error.message} 쓴 내용은 이 기기에 임시 저장돼 있어요` })
      return
    }
    if (error.code === 'NEW_MEMBER_LINK_LIMIT') {
      setBanner({ kind: 'notice', title: '새 회원은 글마다 외부 링크를 2개까지 넣을 수 있어요', text: `${error.message} 링크를 줄인 뒤 다시 게시해 주세요` })
      return
    }
    if (error.status === 401) {
      setBanner({ kind: 'fail', title: '로그인이 풀렸어요', text: '다시 로그인한 뒤 게시해 주세요. 쓴 내용은 이 기기에 임시 저장돼 있어요' })
      return
    }
    if (error.status === 403) {
      setBanner({ kind: 'notice', title: '지금은 글을 쓸 수 없어요', text: error.code === 'NOT_POST_AUTHOR' ? '작성자만 고칠 수 있어요' : '계정이 제한된 동안에는 읽기만 할 수 있어요' })
      return
    }
    const codeField: Record<string, string> = {
      TOPIC_REQUIRED: 'topic', TOPIC_NOT_FOUND: 'topic', TOOL_REQUIRED: 'tools', TOOL_NOT_FOUND: 'tools', RESULT_EXAMPLE_REQUIRED: 'resultText',
      USED_RECIPE_NOT_FOUND: 'usedRecipe', INVALID_IMAGE_URL: 'images', RECIPE_REQUIRED: 'summary',
      INVALID_SOURCE_RECIPE: 'sourceRecipe', MODEL_NAME_REQUIRED: `model-${Math.max(0, form.tools.findIndex((tool) => tool.toolId !== null))}`,
    }
    const found: FormErrors = {}
    if (codeField[error.code]) found[codeField[error.code]] = error.message
    for (const f of error.fieldErrors) found[serverField(f.field)] ??= f.message
    if (Object.keys(found).length) {
      setErrors(found)
      focusFirst(found)
      return
    }
    setBanner({ kind: 'fail', title: editing ? '저장하지 못했어요' : '게시하지 못했어요', text: error.status === 0 ? `${error.message}. 입력한 내용은 그대로 있어요` : '입력한 내용은 그대로 있어요. 잠시 뒤 다시 시도해 주세요' })
  }

  const required = t === 'RECIPE' || t === 'QUESTION'
  const topicOptions = topics.map((x) => ({ value: String(x.id), label: x.name }))

  return (
    <section className={styles.page} onFocusCapture={(event) => {
      if (event.target instanceof HTMLElement && event.target.matches('input, textarea, select')) lastInput.current = event.target
    }}>
      <title>{`${editing ? '글 고치기' : writeTitle[t]} | 써머키`}</title>
      <header className={styles.header}>
        <button type="button" className={iconButtonClass} aria-label="뒤로 가기" onClick={() => dirty ? setBackRequested(true) : onBack()}><ArrowLeft aria-hidden /></button>
        <h1 className="text-headline">{editing ? `${t === 'STORY' ? '자유 글' : postTypeLabel[t]} 고치기` : writeTitle[t]}</h1>
        <Button variant="ghost" className={styles.publish} loading={sending} disabled={images.uploading} onClick={() => submit()}>{editing ? '저장' : '홈에 올리기'}</Button>
      </header>

      <div className={styles.tabs} role="tablist" aria-label="작성과 미리보기">
        {(['write', 'preview'] as const).map((key) => (
          <button key={key} type="button" role="tab" id={`tab-${key}`} aria-selected={tab === key} aria-controls={`panel-${key}`} className={styles.tab} onClick={() => setTab(key)}>
            {key === 'write' ? '작성' : '미리보기'}
          </button>
        ))}
      </div>

      {!editing && storageFailed && <p className={styles.failBanner} role="alert">임시 저장하지 못했어요. 현재 화면의 입력은 그대로 있어요.</p>}
      {!editing && savedAt && !storageFailed && <p className={styles.saved} role="status"><Check aria-hidden />{time.format(new Date(savedAt))}에 임시 저장함</p>}

      {banner && (
        <div className={banner.kind === 'fail' ? styles.failBanner : styles.noticeBanner} role="alert">
          <TriangleAlert aria-hidden />
          <div>
            <p className="text-body-2-strong">{banner.title}</p>
            <p>{banner.text}</p>
            {banner.kind === 'fail' && <Button variant="ghost" className={styles.retry} disabled={images.uploading || sending} onClick={() => submit()}>다시 시도</Button>}
          </div>
        </div>
      )}

      {tab === 'preview' ? (
        <div id="panel-preview" role="tabpanel" aria-labelledby="tab-preview">
          <Preview form={form} devTopic={devTopic} />
        </div>
      ) : (
        <div id="panel-write" role="tabpanel" aria-labelledby="tab-write" className={styles.fields} tabIndex={-1} onPaste={(event) => {
          if (!sending) pasteImages(event, images.choose)
        }}>
          {editing && t === 'RECIPE' && (
            <div className={styles.verificationNote} role="note">
              <Bell aria-hidden />
              <div>
                <p className="text-body-2-strong">고쳐도 확인 날짜는 그대로예요</p>
                <p>레시피를 다시 실행해 봤다면 상세 화면에서 ‘지금도 되는지 확인했어요’를 눌러 주세요.</p>
              </div>
            </div>
          )}
          <Input
            id="title"
            label={required ? '제목' : '제목 (선택)'}
            value={form.title}
            maxLength={LIMITS.title}
            onChange={(e) => set({ title: e.target.value })}
            error={errors.title}
            helper={t === 'QUESTION' ? '무엇이 안 되는지 한 문장으로 적어 주세요' : t === 'RESULT' ? '무엇을 만들었는지 적어 주세요' : '다른 사람이 검색할 낱말을 넣어 주세요'}
          />

          {t === 'RECIPE' && (
            <>
              <Textarea id="summary" label="한 줄 소개" rows={2} maxLength={LIMITS.summary} showCounter value={r.summary} onChange={(e) => setRecipe({ summary: e.target.value })} error={errors.summary} helper="목록과 공유 미리보기에 보여요" />
              <SourceRecipeField value={r.sourceRecipe ?? null} postId={postId} error={errors.sourceRecipe} onChange={(sourceRecipe) => setRecipe({ sourceRecipe })} />
            </>
          )}

          {t === 'RESULT' && (
            <ImagesField label="이미지" help="본문에 이미지나 링크 중 하나는 있어야 해요. 이미지가 없으면 본문에 링크를 적어 주세요" images={images} error={errors.images} />
          )}

          {t !== 'RECIPE' && (
            <Textarea
              id="body"
              label={t === 'QUESTION' ? '무엇이 막혔나요' : t === 'RESULT' ? '설명' : '내용'}
              rows={8}
              maxLength={LIMITS.body}
              value={form.body}
              onChange={(e) => set({ body: e.target.value })}
              error={errors.body}
              helper={t === 'QUESTION' ? '오류 문구가 있으면 그대로 붙여 넣어 주세요' : t === 'RESULT' ? '어떻게 만들었는지 적으면 따라 하기 쉬워요. Markdown을 쓸 수 있어요' : 'Markdown을 쓸 수 있어요. 미리보기에서 확인해 보세요'}
            />
          )}

          {t === 'RESULT' && <UsedRecipeSelect value={form.usedRecipeId} onChange={(usedRecipeId) => set({ usedRecipeId })} error={errors.usedRecipe} nickname={me.nickname ?? ''} />}

          {t === 'QUESTION' && (
            <Textarea id="attempts" label="해 본 것" helper="이미 해 본 방법을 적으면 같은 답을 덜 받아요" rows={4} maxLength={LIMITS.body} value={form.attempts ?? ''} onChange={(e) => set({ attempts: e.target.value })} error={errors.attempts} />
          )}

          <Select
            id="topic"
            label={required ? '주제' : '주제 (선택)'}
            options={[{ value: '', label: required ? '주제를 골라 주세요' : '고르지 않음' }, ...topicOptions]}
            value={form.topicId === null ? '' : String(form.topicId)}
            onChange={(e) => set({ topicId: e.target.value ? Number(e.target.value) : null })}
            error={errors.topic}
          />

          <ToolsField rows={form.tools} tools={tools} required={required} requireModel={t === 'RECIPE'} onChange={(rows) => set({ tools: rows })} errors={errors} />

          {t === 'RECIPE' && (
            <>
              <Select
                id="difficulty"
                label="난이도"
                options={[{ value: '', label: '난이도를 골라 주세요' }, ...(Object.keys(difficultyLabel) as Difficulty[]).map((d) => ({ value: d, label: difficultyLabel[d] }))]}
                value={r.difficulty}
                onChange={(e) => setRecipe({ difficulty: e.target.value as Difficulty | '' })}
                error={errors.difficulty}
              />
              {devTopic && (
                <Select
                  id="devStage"
                  label="개발 단계 (선택)"
                  options={[{ value: '', label: '고르지 않음' }, ...(Object.keys(devStageLabel) as DevStage[]).map((d) => ({ value: d, label: devStageLabel[d] }))]}
                  value={r.devStage}
                  onChange={(e) => setRecipe({ devStage: e.target.value as DevStage | '' })}
                />
              )}
              <Textarea id="prerequisites" label="준비물 (선택)" rows={3} maxLength={LIMITS.long} value={r.prerequisites} onChange={(e) => setRecipe({ prerequisites: e.target.value })} helper="줄을 바꿔 하나씩 적어 주세요" error={errors.prerequisites} />
              <PromptField value={r.prompt} onChange={(prompt) => setRecipe({ prompt })} error={errors.prompt} />
              <StepsField steps={r.steps} onChange={(steps) => setRecipe({ steps })} error={errors.steps} />
              <fieldset className={styles.fieldset}>
                <legend className={styles.label}>결과 예시</legend>
                <p className={styles.help}>이미지, 글, 링크 중 하나 이상 넣어 주세요</p>
                <Textarea id="resultText" label="결과 글 (선택)" rows={4} maxLength={LIMITS.long} value={r.resultText} onChange={(e) => setRecipe({ resultText: e.target.value })} error={errors.resultText} helper="받은 결과를 그대로 붙여 넣어도 돼요" />
                <ImagesField label="결과 이미지 (선택)" help="PNG, JPEG, WebP, GIF 파일 5MB까지, 10장까지 올릴 수 있어요" images={images} error={errors.images} />
                <Input id="resultLink" label="결과 링크 (선택)" type="url" maxLength={LIMITS.link} value={r.resultLink} onChange={(e) => setRecipe({ resultLink: e.target.value })} error={errors.resultLink} helper="공유 링크가 있으면 넣어 주세요" />
              </fieldset>
              <Textarea id="troubleshooting" label="잘 안될 때 (선택)" rows={3} maxLength={LIMITS.long} value={r.troubleshooting} onChange={(e) => setRecipe({ troubleshooting: e.target.value })} helper="자주 막히는 부분과 푸는 방법을 적어 주세요" error={errors.troubleshooting} />
            </>
          )}

          {(t === 'STORY' || t === 'TIP' || t === 'QUESTION') && (
            <ImagesField label={t === 'QUESTION' ? '화면 캡처 (선택)' : '이미지 (선택)'} help="PNG, JPEG, WebP, GIF 파일 5MB까지, 10장까지 올릴 수 있어요" images={images} error={errors.images} />
          )}

          <TagInput tags={form.tags} onChange={(tags) => set({ tags })} error={errors.tags} />
        </div>
      )}

      <SecretConfirm findings={secret} fieldLabel={(f) => fieldLabel[f] ?? ''} onConfirm={() => submit(true)} onCancel={() => setSecret(null)} />
      <ConfirmModal
        open={backRequested || blocker.state === 'blocked'}
        kind="destructive"
        title={editing ? '고친 내용을 버릴까요?' : '쓰던 글을 두고 나갈까요?'}
        body={<>
          {editing ? '저장하지 않고 나가면 고친 내용이 사라져요' : discardRequested ? '임시 저장하지 못했어요. 지금 나가면 마지막 입력을 복원할 수 없어요.' : '나갈 때까지 쓴 내용은 이 기기에 임시 저장해요. AI 정보 공유에서 이어서 쓸 수 있어요.'}
          {images.uploading && ' 지금 나가면 올리는 중인 이미지는 복원할 수 없어요.'}
        </>}
        cancelLabel={editing ? '계속 고치기' : '계속 쓰기'}
        confirmLabel={discardRequested ? '저장하지 않고 나가기' : '나가기'}
        onConfirm={leave}
        onCancel={stay}
      />
    </section>
  )
}

// 결과물에 이어 줄 레시피. 써봤거나 저장한 레시피에서 고른다
function UsedRecipeSelect({ value, onChange, error, nickname }: { value: number | null; onChange: (id: number | null) => void; error?: string; nickname: string }) {
  const tried = useUserTried(nickname)
  const saved = useSavedPosts(Boolean(nickname))
  const options = new Map<number, string>()
  tried.data?.pages.flatMap((p) => p.items).forEach((x) => x.recipeTitle && options.set(x.recipeId, x.recipeTitle))
  saved.data?.pages.flatMap((p) => p.items).filter((p) => p.type === 'RECIPE' && p.title).forEach((p) => options.set(p.id, p.title!))
  if (value !== null && !options.has(value)) options.set(value, '지금 이어 둔 레시피')
  return (
    <Select
      id="usedRecipe"
      label="사용한 레시피 (선택)"
      options={[{ value: '', label: '이어 두지 않음' }, ...[...options].map(([id, title]) => ({ value: String(id), label: title }))]}
      value={value === null ? '' : String(value)}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      helper="써봤어요를 남겼거나 저장한 레시피에서 고를 수 있어요"
      error={error}
    />
  )
}

// 미리보기는 상세 화면과 같은 부품으로 그린다
function Preview({ form, devTopic }: { form: Form; devTopic: boolean }) {
  const { data: topics = [] } = useTopics()
  const { data: tools = [] } = useTools()
  const topic = topics.find((x) => x.id === form.topicId)
  const r = form.recipe
  const recipe: Recipe | null = form.type === 'RECIPE'
    ? {
        summary: r.summary, difficulty: (r.difficulty || 'BEGINNER') as Difficulty, devStage: devTopic && r.devStage ? r.devStage : null,
        prerequisites: r.prerequisites || null, prompt: r.prompt, steps: r.steps.filter((s) => s.trim()), resultText: r.resultText || null,
        resultLink: r.resultLink || null, troubleshooting: r.troubleshooting || null, verifiedAt: null, staleStatus: 'NORMAL', hasRiskyCommand: false,
        tried: { successCount: 0, failCount: 0, lastSuccessAt: null }, sourceRecipe: r.sourceRecipe ?? null,
      }
    : null
  const body = postBody(form)
  const isEmpty = !form.title.trim() && !body.trim() && !r.prompt.trim() && !r.sourceRecipe && form.imageUrls.length === 0

  if (isEmpty) return <p className={styles.help}>아직 미리 볼 내용이 없어요. 작성 탭에서 내용을 적어 주세요</p>

  return (
    <article className={styles.preview}>
      <div className={styles.previewTags}>
        <Tag kind="neutral">{postTypeLabel[form.type]}</Tag>
        {topic && <Tag>{topic.name}</Tag>}
      </div>
      {form.title && <h2 className="text-title-2">{form.title}</h2>}
      {recipe && <p className={styles.help}>{recipe.summary}</p>}
      <div className={styles.previewTags}>
        {form.tools.filter((x) => x.toolId !== null).map((x, i) => {
          const name = tools.find((tool) => tool.id === x.toolId)?.name ?? ''
          return <Tag key={i} kind="neutral">{x.modelName ? `${name} ${x.modelName}` : name}</Tag>
        })}
        {recipe && r.difficulty && <Tag kind="neutral">{difficultyLabel[recipe.difficulty]}</Tag>}
      </div>
      {recipe ? (
        <RecipeView postId={0} recipe={recipe} imageUrls={form.imageUrls} loggedIn preview />
      ) : (
        <>
          <PostBody body={form.body} attempts={form.type === 'QUESTION' ? form.attempts : undefined} />
          {form.imageUrls.map((url, i) => <img key={url} className={styles.previewImage} src={url} alt={`첨부 이미지 ${i + 1}`} />)}
        </>
      )}
      {form.tags.length > 0 && <p className={styles.help}>{form.tags.map((tag) => `#${tag}`).join(' ')}</p>}
    </article>
  )
}
