import { describe, expect, it } from 'vitest'
import { splitMentions } from '../../shared/lib/mentions'
import { insertMention, mentionQuery } from './mention'

describe('멘션', () => {
  it('앞에 글자가 붙지 않은 @닉네임만 나눈다', () => {
    expect(splitMentions('@하루 고마워요 mail@test.com')).toEqual([
      { text: '@하루', mention: '하루' },
      { text: ' 고마워요 mail@test.com' },
    ])
  })

  it('커서 앞에서 쓰던 닉네임 조각을 찾는다', () => {
    expect(mentionQuery('안녕 @하루', 6)).toBe('하루')
    expect(mentionQuery('안녕 @', 4)).toBe('')
    expect(mentionQuery('mail@하루', 7)).toBeNull()
  })

  it('고른 닉네임으로 바꾸고 뒤에 한 칸 띄운다', () => {
    expect(insertMention('안녕 @하 반가워', 5, '하루공부')).toEqual({ text: '안녕 @하루공부  반가워', caret: 9 })
  })
})
