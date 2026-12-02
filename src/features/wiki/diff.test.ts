import { describe, expect, it } from 'vitest'
import { charDelta, diffLines } from './diff'

describe('줄 비교', () => {
  it('바뀐 줄만 지우고 더한 것으로 표시한다', () => {
    const lines = diffLines('하나\n둘\n셋', '하나\n둘 고침\n셋\n넷')
    expect(lines).toEqual([
      { kind: 'same', text: '하나' },
      { kind: 'del', text: '둘' },
      { kind: 'add', text: '둘 고침' },
      { kind: 'same', text: '셋' },
      { kind: 'add', text: '넷' },
    ])
    expect(charDelta(lines)).toEqual({ added: 5, removed: 1 })
  })

  it('같은 본문은 바뀐 줄이 없다', () => {
    expect(diffLines('a\nb', 'a\nb').every((l) => l.kind === 'same')).toBe(true)
  })
})
