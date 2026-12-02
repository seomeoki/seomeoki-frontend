import { describe, expect, it } from 'vitest'
import { timeAgo } from './time'

const now = Date.parse('2026-12-02T12:00:00Z')
const before = (minutes: number) => new Date(now - minutes * 60_000).toISOString()

describe('timeAgo', () => {
  it.each([
    [0, '방금 전'],
    [35, '35분 전'],
    [120, '2시간 전'],
    [60 * 30, '어제'],
    [60 * 24 * 3, '3일 전'],
    [60 * 24 * 14, '2주 전'],
    [60 * 24 * 40, '1달 전'],
    [60 * 24 * 400, '1년 전'],
  ])('%i분 전은 %s', (minutes, label) => {
    expect(timeAgo(before(minutes), now)).toBe(label)
  })
})
