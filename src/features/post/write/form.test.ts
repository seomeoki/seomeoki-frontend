import { describe, expect, it } from 'vitest'
import { emptyForm, findSecrets, isBlank, toRequest, validate } from './form'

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
    const body = toRequest(form, false, false)
    expect(body.tools).toEqual([{ toolId: 2, modelName: undefined }])
    expect(body.recipe).toMatchObject({ devStage: undefined, steps: ['a'], resultLink: undefined })
    expect(body.body).toBeUndefined()
    expect(toRequest(form, true, true).type).toBeUndefined()
  })

  it('인증 키처럼 보이는 줄을 찾는다', () => {
    expect(findSecrets({ ...emptyForm('STORY'), body: '안녕\nsk-abcdefghijklmnopqrstu' })).toEqual([{ field: 'body', message: '2번째 줄에 인증 키처럼 보이는 값이 있어요' }])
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
    expect(toRequest(form, true, false).recipe?.sourceRecipeId).toBe(4)
    expect(toRequest(form, true, false).usedRecipeId).toBeUndefined()
    form.recipe.sourceRecipe = null
    expect(toRequest(form, true, false).recipe?.sourceRecipeId).toBeNull()
  })
})
