import { api } from '../../../shared/api'
import type { DevStage, PostDetail } from '../detail'
import type { Difficulty, PostType } from '../types'

export type ToolRow = { toolId: number | null; modelName: string }

export type RecipeFields = {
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

export const emptyRecipe = (): RecipeFields => ({ summary: '', difficulty: '', devStage: '', prerequisites: '', prompt: '', steps: [], resultText: '', resultLink: '', troubleshooting: '' })

export function emptyForm(type: PostType): PostForm {
  return { type, title: '', body: '', topicId: null, tools: type === 'RECIPE' || type === 'QUESTION' ? [{ toolId: null, modelName: '' }] : [], tags: [], imageUrls: [], usedRecipeId: null, recipe: emptyRecipe() }
}

const attemptsHeading = '\n\n## 해 본 것\n\n'

export function postBody(form: PostForm) {
  const attempts = form.attempts?.trim()
  return form.type === 'QUESTION' && attempts ? form.body.trimEnd() + attemptsHeading + attempts : form.body
}

function questionParts(body: string) {
  if (!body.includes(attemptsHeading)) return { body }
  let fence = ''
  const lines = body.split('\n')
  for (const [index, line] of lines.entries()) {
    const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (match) {
      if (!fence) fence = match[1]
      else if (match[1].startsWith(fence) && !match[2].trim()) fence = ''
    }
    if (fence || line !== '## 해 본 것' || lines[index - 1] !== '' || lines[index + 1] !== '') continue
    const attempts = lines.slice(index + 2).join('\n')
    if (attempts.trim()) return { body: lines.slice(0, index - 1).join('\n'), attempts }
  }
  return { body }
}

// 수정 화면은 상세 응답으로 양식을 채운다
export function fromPost(post: PostDetail): PostForm {
  const r = post.recipe
  return {
    type: post.type,
    title: post.title ?? '',
    ...(post.type === 'QUESTION' ? questionParts(post.body) : { body: post.body }),
    topicId: post.topicId,
    tools: post.tools.map((t) => ({ toolId: t.id, modelName: t.modelName ?? '' })),
    tags: post.tags,
    imageUrls: post.imageUrls,
    usedRecipeId: post.usedRecipe && !post.usedRecipe.deleted ? post.usedRecipe.id : null,
    recipe: r
      ? {
          summary: r.summary, difficulty: r.difficulty, devStage: r.devStage ?? '', prerequisites: r.prerequisites ?? '', prompt: r.prompt,
          steps: r.steps, resultText: r.resultText ?? '', resultLink: r.resultLink ?? '', troubleshooting: r.troubleshooting ?? '',
        }
      : emptyRecipe(),
  }
}

const opt = (value: string) => value.trim() || undefined

// 서버 요청 본문. 비운 선택 항목은 보내지 않는다
export function toRequest(form: PostForm, editing: boolean, devTopic: boolean, confirm?: boolean) {
  const recipe = form.type === 'RECIPE'
  const r = form.recipe
  return {
    type: editing ? undefined : form.type,
    title: opt(form.title),
    body: opt(postBody(form)) ?? (recipe || editing ? undefined : ''),
    topicId: form.topicId ?? undefined,
    tools: form.tools.filter((t) => t.toolId !== null).map((t) => ({ toolId: t.toolId, modelName: opt(t.modelName) })),
    tags: form.tags,
    imageUrls: form.imageUrls,
    usedRecipeId: form.type === 'RESULT' ? form.usedRecipeId ?? undefined : undefined,
    recipe: recipe
      ? {
          summary: r.summary.trim(), difficulty: r.difficulty || undefined, devStage: devTopic && r.devStage ? r.devStage : undefined,
          prerequisites: opt(r.prerequisites), prompt: r.prompt, steps: r.steps.map((s) => s.trim()).filter(Boolean),
          resultText: opt(r.resultText), resultLink: opt(r.resultLink), troubleshooting: opt(r.troubleshooting),
        }
      : undefined,
    confirm,
  }
}

const LINK = /https?:\/\/\S+/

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
export const FIELD_ORDER = ['title', 'summary', 'images', 'body', 'attempts', 'topic', 'tools', 'difficulty', 'prompt', 'resultText', 'resultLink']

// 서버 오류의 입력 이름을 양식 칸으로 바꾼다
export function serverField(field: string) {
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
  return fields.flatMap(([field, text]) => {
    const line = text.split('\n').findIndex((l) => SECRET.test(l))
    return line < 0 ? [] : [{ field, message: `${line + 1}번째 줄에 인증 키처럼 보이는 값이 있어요` }]
  })
}

export function createPost(form: PostForm, devTopic: boolean, confirm?: boolean) {
  return api<PostDetail>('/posts', { method: 'POST', body: toRequest(form, false, devTopic, confirm) })
}

export function updatePost(id: number, form: PostForm, devTopic: boolean, confirm?: boolean) {
  return api<PostDetail>(`/posts/${id}`, { method: 'PATCH', body: toRequest(form, true, devTopic, confirm) })
}

// 임시 저장은 유형마다 이 기기에 하나씩 둔다
const DRAFT = 'seomeoki.draft.'
export type Draft = { savedAt: string; form: PostForm }

export function saveDraft(form: PostForm) {
  const draft: Draft = { savedAt: new Date().toISOString(), form }
  try {
    localStorage.setItem(DRAFT + form.type, JSON.stringify(draft))
    return draft.savedAt
  } catch {
    return null
  }
}

export function readDraft(type: PostType): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT + type)
    return raw ? (JSON.parse(raw) as Draft) : null
  } catch {
    return null
  }
}

export function clearDraft(type: PostType) {
  try {
    localStorage.removeItem(DRAFT + type)
  } catch {
    // 저장소를 못 쓰는 브라우저는 지울 것도 없다
  }
}

// 가장 최근에 저장한 임시 글
export function latestDraft(types: PostType[]) {
  return types.map(readDraft).filter((d): d is Draft => d !== null).sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0] ?? null
}

export function isBlank(form: PostForm) {
  const r = form.recipe
  return !form.title.trim() && !postBody(form).trim() && form.tags.length === 0 && form.imageUrls.length === 0 && !r.summary.trim() && !r.prompt.trim() && !r.resultText.trim()
}
