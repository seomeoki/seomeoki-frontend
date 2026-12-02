import { useInfiniteQuery } from '@tanstack/react-query'
import { api, type CursorPage } from '../../shared/api'
import type { Author } from '../post/types'

// 백엔드 알림 응답. message는 운영 조치처럼 서버가 문구를 정한 알림에만 있다
export type NotificationType = 'COMMENT' | 'LIKE' | 'TRIED' | 'ACCEPTED' | 'MENTION' | 'NEW_FOLLOWER' | 'RECHECK_REQUEST' | 'REPORT_ACTION'

export type Notification = {
  id: number
  type: NotificationType
  actor: Author | null
  targetType: 'POST' | 'COMMENT' | 'WIKI' | 'USER'
  targetId: number
  message?: string | null
  read: boolean
  createdAt: string
}

export const notificationsKey = ['notifications', 'list'] as const

export function useNotifications(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: notificationsKey,
    queryFn: ({ pageParam, signal }) => api<CursorPage<Notification>>('/notifications', { query: { cursor: pageParam, size: 20 }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
  })
}

// ids가 없으면 모두 읽음으로 바꾼다
export function markRead(ids?: number[]) {
  return api<void>('/notifications/read', { method: 'POST', body: ids ? { ids } : {} })
}
