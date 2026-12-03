import { api, ApiError } from '../../../shared/api'
import type { DevStage, PostDetail, RecipeReference } from '../detail'
import { joinQuestion, questionParts } from '../question'
import type { Difficulty, PostType } from '../types'

export type ToolRow = { toolId: number | null; modelName: string }

export type RecipeFields = {
  sourceRecipe: RecipeReference | null
  summary: string
  difficulty: Difficulty | ''
  devStage: DevStage | ''
  prerequisites: string
  prompt: string
  steps: string[]
  resultText: string
  resultLink: string
  troubleshooting: string
}

export type PostForm = {
  type: PostType
  title: string
  body: string
  attempts?: string
  topicId: number | null
  tools: ToolRow[]
  tags: string[]
  imageUrls: string[]
  usedRecipeId: number | null
  recipe: RecipeFields
}

export type FormErrors = Partial<Record<string, string>>

export const LIMITS = { title: 100, body: 20000, summary: 150, prompt: 20000, steps: 20, step: 20000, long: 5000, link: 500, tags: 5, tag: 30, tools: 5, model: 100, images: 10 }

export const emptyRecipe = (): RecipeFields => ({ sourceRecipe: null, summary: '', difficulty: '', devStage: '', prerequisites: '', prompt: '', steps: [], resultText: '', resultLink: '', troubleshooting: '' })

export function emptyForm(type: PostType): PostForm {
  return { type, title: '', body: '', topicId: null, tools: type === 'RECIPE' || type === 'QUESTION' ? [{ toolId: null, modelName: '' }] : [], tags: [], imageUrls: [], usedRecipeId: null, recipe: emptyRecipe() }
}

export function postBody(form: PostForm) {
  return form.type === 'QUESTION' ? joinQuestion(form.body, form.attempts).body : form.body
}

// 수정 화면은 상세 응답으로 양식을 채운다
export function fromPost(post: PostDetail): PostForm {
  const r = post.recipe
  return {
    type: post.type,
    title: post.title ?? '',
    ...(post.type === 'QUESTION' ? questionParts(post.body ?? '', post.questionAttemptsOffset) : { body: post.body ?? '' }),
    topicId: post.topicId,
    tools: post.tools.map((t) => ({ toolId: t.id, modelName: t.modelName ?? '' })),
    tags: post.tags,
    imageUrls: post.imageUrls,
    usedRecipeId: post.usedRecipe?.id ?? null,
    recipe: r
      ? {
          sourceRecipe: r.sourceRecipe ?? null,
          summary: r.summary, difficulty: r.difficulty, devStage: r.devStage ?? '', prerequisites: r.prerequisites ?? '', prompt: r.prompt,
          steps: r.steps, resultText: r.resultText ?? '', resultLink: r.resultLink ?? '', troubleshooting: r.troubleshooting ?? '',
        }
      : emptyRecipe(),
  }
}

const opt = (value: string) => value.trim() || undefined

// 새 글은 빈 값을 생략하고 수정은 지운 값만 null로 보낸다
const optionalFields = ['title', 'topicId', 'usedRecipeId'] as const
export type OptionalPostField = typeof optionalFields[number]

function optionalChange<T>(value: T | null, original: T | null | undefined, resend = false) {
  if (resend) return value
  if (original === undefined) return value ?? undefined
  return value === original ? undefined : value
}

export function toRequest(form: PostForm, original: PostForm | undefined, devTopic: boolean, confirm?: boolean, resend?: ReadonlySet<OptionalPostField>) {
  const recipe = form.type === 'RECIPE'
  const r = form.recipe
  const question = form.type === 'QUESTION' ? joinQuestion(form.body, form.attempts) : undefined
  return {
    type: original ? undefined : form.type,
    title: optionalChange(form.title.trim() || null, original ? original.title.trim() || null : undefined, resend?.has('title')),
    body: opt(question?.body ?? form.body) ?? (recipe || original ? undefined : ''),
    questionAttemptsOffset: question?.questionAttemptsOffset,
    topicId: optionalChange(form.topicId, original?.topicId, resend?.has('topicId')),
    tools: form.tools.filter((t) => t.toolId !== null).map((t) => ({ toolId: t.toolId, modelName: opt(t.modelName) })),
    tags: form.tags,
    imageUrls: form.imageUrls,
    usedRecipeId: form.type === 'RESULT' ? optionalChange(form.usedRecipeId, original?.usedRecipeId, resend?.has('usedRecipeId')) : undefined,
    recipe: recipe
      ? {
          sourceRecipeId: r.sourceRecipe?.id ?? null,
          summary: r.summary.trim(), difficulty: r.difficulty || undefined, devStage: devTopic && r.devStage ? r.devStage : undefined,
          prerequisites: opt(r.prerequisites), prompt: r.prompt, steps: r.steps.map((s) => s.trim()).filter(Boolean),
          resultText: opt(r.resultText), resultLink: opt(r.resultLink), troubleshooting: opt(r.troubleshooting),
        }
      : undefined,
    confirm,
  }
}

const LINK = /https?:\/\/\S+/

export function modelErrors(tools: ToolRow[]) {
  const errors: FormErrors = {}
  tools.forEach((tool, index) => {
    if (tool.toolId !== null && !tool.modelName.trim()) errors[`model-${index}`] = '사용한 모델명을 적어 주세요'
  })
  return errors
}

// 브라우저 검사. 키는 입력칸 id와 같다
export function validate(form: PostForm): FormErrors {
  const e: FormErrors = {}
  const t = form.type
  const r = form.recipe
  if ((t === 'RECIPE' || t === 'QUESTION') && !form.title.trim()) e.title = '제목을 적어 주세요'
  if (form.title.length > LIMITS.title) e.title = `제목은 ${LIMITS.title}자까지 적을 수 있어요`
  if (t !== 'RECIPE' && !form.body.trim()) e.body = t === 'QUESTION' ? '무엇이 막혔는지 적어 주세요' : '내용을 적어 주세요'
  if (t === 'QUESTION' && postBody(form).trim().length > LIMITS.body) e.attempts = '두 입력을 합친 본문이 20,000자를 넘어요. 내용을 줄여 주세요'
  if (t === 'RECIPE') {
    Object.assign(e, modelErrors(form.tools))
    if (!r.summary.trim()) e.summary = '한 줄 소개를 적어 주세요'
    if (!r.difficulty) e.difficulty = '난이도를 골라 주세요'
    if (!r.prompt.trim()) e.prompt = '프롬프트를 적어 주세요'
    if (!r.resultText.trim() && !r.resultLink.trim() && form.imageUrls.length === 0) e.resultText = '결과 예시를 이미지, 글, 링크 중 하나 이상 넣어 주세요'
    if (r.resultLink.trim() && !/^https?:\/\/\S+$/.test(r.resultLink.trim())) e.resultLink = 'http나 https로 시작하는 주소를 넣어 주세요'
  }
  if ((t === 'RECIPE' || t === 'QUESTION') && form.topicId === null) e.topic = '주제를 골라 주세요'
  if ((t === 'RECIPE' || t === 'QUESTION') && !form.tools.some((x) => x.toolId !== null)) e.tools = '사용한 도구를 골라 주세요'
  if (t === 'RESULT' && form.imageUrls.length === 0 && !LINK.test(form.body)) e.images = '이미지를 올리거나 본문에 결과 링크를 적어 주세요'
  return e
}

// 화면 위에서 아래 순서. 첫 오류로 포커스를 옮길 때 쓴다
export const FIELD_ORDER = ['title', 'summary', 'sourceRecipe', 'images', 'body', 'attempts', 'topic', 'tools', ...Array.from({ length: LIMITS.tools }, (_, index) => `model-${index}`), 'difficulty', 'prompt', 'resultText', 'resultLink']

// 서버 오류의 입력 이름을 양식 칸으로 바꾼다
export function serverField(field: string) {
  if (field === 'questionAttemptsOffset') return 'attempts'
  if (field === 'recipe.sourceRecipeId') return 'sourceRecipe'
  if (field.startsWith('recipe.steps')) return 'steps'
  if (field.startsWith('recipe.')) return field.slice(7)
  if (field === 'topicId') return 'topic'
  if (field.startsWith('tools')) return 'tools'
  if (field.startsWith('tags')) return 'tags'
  if (field.startsWith('imageUrls')) return 'images'
  return field
}

export const fieldLabel: Record<string, string> = {
  attempts: '해 본 것',
  title: '제목', body: '본문', summary: '한 줄 소개', prerequisites: '준비물', prompt: '프롬프트', steps: '진행 단계', resultText: '결과 글', troubleshooting: '잘 안될 때',
}

// 서버와 같은 검사를 다 할 수는 없어 흔한 키 모양만 먼저 본다
const SECRET = /(sk-[A-Za-z0-9_-]{16,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|AIza[0-9A-Za-z_-]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/

export function findSecrets(form: PostForm) {
  const fields: [string, string][] = [['title', form.title], ['body', form.body]]
  if (form.type === 'QUESTION' && form.attempts) fields.push(['attempts', form.attempts])
  if (form.type === 'RECIPE') {
    const r = form.recipe
    fields.push(['summary', r.summary], ['prerequisites', r.prerequisites], ['prompt', r.prompt], ['resultText', r.resultText], ['troubleshooting', r.troubleshooting])
    r.steps.forEach((s) => fields.push(['steps', s]))
  }
  return findFieldSecrets(fields)
}

export function findFieldSecrets(fields: [string, string][]) {
  return fields.flatMap(([field, text]) => {
    const line = text.split('\n').findIndex((l) => SECRET.test(l))
    return line < 0 ? [] : [{ field, message: `${line + 1}번째 줄에 인증 키처럼 보이는 값이 있어요` }]
  })
}

export function createPost(form: PostForm, devTopic: boolean, confirm?: boolean) {
  return api<PostDetail>('/posts', { method: 'POST', body: toRequest(form, undefined, devTopic, confirm) })
}

export async function updatePost(id: number, form: PostForm, original: PostForm, devTopic: boolean, resend: Set<OptionalPostField>, confirm?: boolean) {
  const body = toRequest(form, original, devTopic, confirm, resend)
  try {
    return await api<PostDetail>(`/posts/${id}`, { method: 'PATCH', body })
  } catch (error) {
    // 저장 여부를 모르는 항목은 재시도할 때 현재 값을 보낸다
    if (!(error instanceof ApiError) || error.status === 0 || error.status >= 500) {
      for (const field of optionalFields) {
        if (body[field] !== undefined) resend.add(field)
      }
    }
    throw error
  }
}

// 회원별로 글 유형마다 하나씩 저장한다
const draftKey = (memberId: number, type: PostType) => `seomeoki.member.${memberId}.draft.${type}`
export type Draft = { savedAt: string; form: PostForm }

export function saveDraft(memberId: number, form: PostForm) {
  const draft: Draft = { savedAt: new Date().toISOString(), form }
  try {
    localStorage.setItem(draftKey(memberId, form.type), JSON.stringify(draft))
    return draft.savedAt
  } catch {
    return null
  }
}

export function readDraft(memberId: number, type: PostType): Draft | null {
  try {
    const raw = localStorage.getItem(draftKey(memberId, type))
    return raw ? (JSON.parse(raw) as Draft) : null
  } catch {
    return null
  }
}

export function clearDraft(memberId: number, type: PostType) {
  try {
    localStorage.removeItem(draftKey(memberId, type))
    return true
  } catch {
    return false
  }
}

// 가장 최근에 저장한 임시 글
export function latestDraft(memberId: number, types: PostType[]) {
  return types.map((type) => readDraft(memberId, type)).filter((d): d is Draft => d !== null).sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0] ?? null
}

export function isBlank(form: PostForm) {
  return !Object.entries(form).some(([key, value]) => key !== 'type' && hasInput(value))
}

function hasInput(value: unknown): boolean {
  if (typeof value === 'string') return Boolean(value.trim())
  if (value && typeof value === 'object') return Object.values(value).some(hasInput)
  return value != null
}
