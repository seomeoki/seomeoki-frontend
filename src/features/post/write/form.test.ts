import { describe, expect, it } from 'vitest'
import { joinQuestion, questionParts } from '../question'
import { emptyForm, findSecrets, isBlank, postBody, toRequest, validate } from './form'

describe('글쓰기 양식', () => {
  it('유형마다 필수 항목을 검사한다', () => {
    expect(Object.keys(validate(emptyForm('STORY')))).toEqual(['body'])
    expect(Object.keys(validate(emptyForm('QUESTION'))).sort()).toEqual(['body', 'title', 'tools', 'topic'])
    expect(Object.keys(validate({ ...emptyForm('RESULT'), body: '만들었어요' }))).toEqual(['images'])
    expect(validate({ ...emptyForm('RESULT'), body: '여기 https://example.com' })).toEqual({})
    expect(Object.keys(validate(emptyForm('RECIPE'))).sort()).toEqual(['difficulty', 'prompt', 'resultText', 'summary', 'title', 'tools', 'topic'])
  })

  it('비운 선택 항목은 보내지 않고 개발 주제가 아니면 개발 단계를 뺀다', () => {
    const form = { ...emptyForm('RECIPE'), title: '제목', topicId: 1, tools: [{ toolId: 2, modelName: '' }, { toolId: null, modelName: 'x' }] }
    form.recipe = { ...form.recipe, summary: '소개', difficulty: 'BEGINNER', devStage: 'TEST', prompt: 'p', steps: ['a', ' '], resultText: '결과' }
    const body = toRequest(form, undefined, false)
    expect(body.tools).toEqual([{ toolId: 2, modelName: undefined }])
    expect(body.recipe).toMatchObject({ devStage: undefined, steps: ['a'], resultLink: undefined })
    expect(body.body).toBeUndefined()
    expect(toRequest(form, form, true).type).toBeUndefined()
  })

  it('결과물의 제목과 주제와 사용한 레시피를 지우거나 바꾼 값만 전송한다', () => {
    const original = { ...emptyForm('RESULT'), title: '기존 제목', topicId: 1, usedRecipeId: 2 }
    const cleared = { ...original, title: ' ', topicId: null, usedRecipeId: null }
    expect(toRequest(cleared, original, false)).toMatchObject({ title: null, topicId: null, usedRecipeId: null })
    const changed = { ...original, title: '새 제목', topicId: 7, usedRecipeId: 9 }
    expect(toRequest(changed, original, false)).toMatchObject({ title: '새 제목', topicId: 7, usedRecipeId: 9 })
    const unchanged = toRequest(original, original, false)
    expect(unchanged.title).toBeUndefined()
    expect(unchanged.topicId).toBeUndefined()
    expect(unchanged.usedRecipeId).toBeUndefined()
  })

  it('인증 키처럼 보이는 줄을 찾는다', () => {
    expect(findSecrets({ ...emptyForm('STORY'), body: '안녕\nsk-abcdefghijklmnopqrstu' })).toEqual([{ field: 'body', message: '2번째 줄에 인증 키처럼 보이는 값이 있어요' }])
  })

  it('질문의 두 입력과 소제목을 합쳐서 본문 길이를 검사한다', () => {
    const form = { ...emptyForm('QUESTION'), body: '첫 질문', attempts: '다시 실행했어요' }
    expect(toRequest(form, undefined, false).body).toBe('첫 질문\n\n## 해 본 것\n\n다시 실행했어요')
    expect(postBody({ ...form, attempts: ' ' })).toBe('첫 질문')
    expect(isBlank({ ...form, body: '' })).toBe(false)
    const boundary = { ...form, body: '가'.repeat(20000 - postBody({ ...form, body: '' }).length) }
    expect(validate(boundary).attempts).toBeUndefined()
    expect(validate({ ...boundary, attempts: boundary.attempts + '나' }).attempts).toBeTruthy()
  })

  it('이미 저장한 본문은 소제목을 직접 적어도 나누지 않는다', () => {
    const body = '사용 예시\n\n## 해 본 것\n\n직접 쓴 제목'
    expect(questionParts(body)).toEqual({ body })
    expect(questionParts(body, 1)).toEqual({ body })
    const problem = String.fromCodePoint(0x20000) + ' ' + body
    const attempts = '다른 시도\n\n## 해 본 것\n\n직접 쓴 두 번째 제목'
    const joined = joinQuestion('  ' + problem + '  ', attempts)
    expect(joined.questionAttemptsOffset).toBe(problem.length)
    expect(questionParts(joined.body, joined.questionAttemptsOffset)).toEqual({ body: problem, attempts })
  })

  it('레시피에 고른 도구마다 모델명이 필요하고 다른 글은 모델명을 비울 수 있다', () => {
    const tools = [{ toolId: 1, modelName: '모델' }, { toolId: 2, modelName: '  ' }, { toolId: null, modelName: '' }]
    expect(validate({ ...emptyForm('RECIPE'), tools })).toHaveProperty('model-1')
    expect(validate({ ...emptyForm('RECIPE'), tools })).not.toHaveProperty('model-2')
    expect(validate({ ...emptyForm('QUESTION'), tools })).not.toHaveProperty('model-1')
  })

  it('삭제된 원본도 기존 연결을 보존하고 직접 해제할 때만 비운다', () => {
    const form = emptyForm('RECIPE')
    form.recipe.sourceRecipe = { id: 4, title: null, deleted: true }
    expect(isBlank(form)).toBe(false)
    expect(toRequest(form, form, false).recipe?.sourceRecipeId).toBe(4)
    expect(toRequest(form, form, false).usedRecipeId).toBeUndefined()
    form.recipe.sourceRecipe = null
    expect(toRequest(form, form, false).recipe?.sourceRecipeId).toBeNull()
  })
})
