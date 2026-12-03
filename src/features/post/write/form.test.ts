import { describe, expect, it } from 'vitest'
import { emptyForm, findSecrets, toRequest, validate } from './form'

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
})
