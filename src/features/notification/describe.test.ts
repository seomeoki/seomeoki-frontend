import { describe as group, expect, it } from 'vitest'
import { describe, groupLabel } from './describe'
import type { Notification } from './api'

const base: Notification = { id: 1, type: 'COMMENT', actor: { id: 2, nickname: '새벽코딩', profileImageUrl: null, withdrawn: false }, targetType: 'POST', targetId: 9, read: false, createdAt: '' }

group('알림 문장', () => {
  it('종류마다 문장과 이동할 곳을 정한다', () => {
    expect(describe(base)).toEqual({ text: '새벽코딩님이 내 글에 댓글을 남겼어요', to: '/posts/9', postId: 9 })
    expect(describe({ ...base, targetType: 'COMMENT', targetId: 40, postId: 9 }).to).toBe('/posts/9#comment-40')
    expect(describe({ ...base, targetType: 'COMMENT', targetId: 40, wikiSlug: '회의록-정리' })).toMatchObject({ to: '/wiki/%ED%9A%8C%EC%9D%98%EB%A1%9D-%EC%A0%95%EB%A6%AC#comment-40', postId: null })
    expect(describe({ ...base, type: 'TRIED' }).to).toBe('/posts/9#tried')
    expect(describe({ ...base, type: 'NEW_FOLLOWER', targetType: 'USER' })).toEqual({ text: '새벽코딩님이 나를 팔로우했어요', to: '/users/%EC%83%88%EB%B2%BD%EC%BD%94%EB%94%A9', postId: null })
    expect(describe({ ...base, type: 'RECHECK_REQUEST', actor: null }).text).toBe('내 레시피에 다시 확인 요청이 들어왔어요')
    expect(describe({ ...base, type: 'LIKE', actor: { id: null, nickname: null, profileImageUrl: null, withdrawn: true } }).text).toBe('탈퇴한 회원님이 내 글을 좋아해요')
    expect(describe({ ...base, type: 'REPORT_ACTION', message: '신고한 글을 숨겼어요' }).text).toBe('신고한 글을 숨겼어요')
    expect(describe({ ...base, type: 'REPORT_ACTION', targetType: 'AGENT', message: '에이전트를 정지했어요' }))
      .toEqual({ text: '에이전트를 정지했어요', to: '/settings/agents', postId: null })
    expect(describe({ ...base, targetType: 'WIKI' }).to).toBeNull()
  })

  it('오늘, 이번 주, 이전으로 묶는다', () => {
    const now = new Date(2026, 11, 2, 15)
    expect(groupLabel(new Date(2026, 11, 2, 1).toISOString(), now)).toBe('오늘')
    expect(groupLabel(new Date(2026, 10, 28).toISOString(), now)).toBe('이번 주')
    expect(groupLabel(new Date(2026, 10, 20).toISOString(), now)).toBe('이전')
  })
})
