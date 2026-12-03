import { useQuery } from '@tanstack/react-query'
import { ApiError, api } from '../../shared/api'

// 백엔드 GET /auth/me 응답. 온보딩 전에는 닉네임이 없다
export type Me = {
  id: number
  nickname: string | null
  bio: string | null
  profileImageUrl: string | null
  role: 'MEMBER' | 'ADMIN'
  status: 'ACTIVE' | 'RESTRICTED' | 'WITHDRAWN'
  onboarded: boolean
}

export const meQueryKey = ['me'] as const

// 401은 방문자로 본다
export async function fetchMe(): Promise<Me | null> {
  try {
    return await api<Me>('/auth/me')
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

const sessionQuery = { queryKey: meQueryKey, queryFn: fetchMe, staleTime: 5 * 60_000 }
export function useSession() {
  return useQuery(sessionQuery)
}

// 가입 전에는 공개 화면에서 방문자와 같은 동작을 제공한다
export function useMe() {
  return useQuery({ ...sessionQuery, select: (viewer) => viewer?.onboarded ? viewer : null })
}

export const unreadCountQueryKey = ['notifications', 'unread-count'] as const

// 읽지 않은 알림 수는 1분마다, 창에 돌아왔을 때 다시 조회한다
export function useUnreadCount(enabled: boolean) {
  return useQuery({
    queryKey: unreadCountQueryKey,
    queryFn: () => api<{ count: number }>('/notifications/unread-count'),
    enabled,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    select: (data) => data.count,
  })
}

// 세션을 끝내고 로그인 정보 캐시를 지운다
export async function logout() {
  await api<void>('/auth/logout', { method: 'POST' })
}
