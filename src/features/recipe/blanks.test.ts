import { describe, expect, it } from 'vitest'
import { blankNames, fillBlanks, splitBlanks } from './blanks'

describe('프롬프트 빈칸', () => {
  it('이름을 한 번씩 순서대로 모은다', () => {
    expect(blankNames('{{과목}}의 {{ 단원 }}', '{{과목}} 다시 {{난이도}}')).toEqual(['과목', '단원', '난이도'])
  })

  it('채운 값만 바꾸고 비운 빈칸은 그대로 둔다', () => {
    expect(fillBlanks('{{과목}} {{단원}}', { 과목: '영어', 단원: '  ' })).toBe('영어 {{단원}}')
  })

  it('글과 빈칸을 나눈다', () => {
    expect(splitBlanks('a {{b}} c')).toEqual([{ text: 'a ' }, { text: '{{b}}', blank: 'b' }, { text: ' c' }])
  })
})
