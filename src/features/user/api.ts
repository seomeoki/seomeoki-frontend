import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api, type CursorPage } from '../../shared/api'
import type { Author, PostSummary } from '../post/types'
import type { TaxonomyItem } from '../topic/api'

// 백엔드 GET /users/{nickname} 응답
export type Profile = {
  id: number
  nickname: string
  bio: string | null
  profileImageUrl: string | null
  topics: TaxonomyItem[]
  tools: TaxonomyItem[]
  createdAt: string
  followerCount: number
  followingCount: number
  following: boolean
  // 백엔드 프로필 응답에 아직 없다. 없으면 글 수를 숨긴다
  postCount?: number
}

export type OnboardingInput = { nickname: string; topicIds: number[]; toolIds: number[] }

export const profileKey = (nickname: string) => ['profile', nickname] as const

export function useProfile(nickname: string) {
  return useQuery({ queryKey: profileKey(nickname), queryFn: () => api<Profile>(`/users/${encodeURIComponent(nickname)}`), enabled: nickname !== '' })
}

// 최근 활동이 많은 회원. 백엔드 설계의 GET /users/recommended
export function useRecommendedPeople() {
  return useQuery({ queryKey: ['users', 'recommended'], queryFn: () => api<Profile[]>('/users/recommended') })
}

export function saveOnboarding(input: OnboardingInput) {
  return api<Profile>('/users/me/onboarding', { method: 'PUT', body: input })
}

export function setFollow(nickname: string, follow: boolean) {
  return api<void>(`/users/${encodeURIComponent(nickname)}/follow`, { method: follow ? 'PUT' : 'DELETE' })
}

// 커서 목록을 무한 조회로 부른다
function useCursorList<T>(key: readonly unknown[], path: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam, signal }) => api<CursorPage<T>>(path, { query: { cursor: pageParam, size: 20 }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
  })
}

const userPath = (nickname: string) => `/users/${encodeURIComponent(nickname)}`

export const useUserPosts = (nickname: string) => useCursorList<PostSummary>(['profile', nickname, 'posts'], `${userPath(nickname)}/posts`)

export const useSavedPosts = (enabled: boolean) => useCursorList<PostSummary>(['saves'], '/users/me/saves', enabled)

// 백엔드 써봤어요 응답에 어느 레시피인지를 더한 기록
export type TriedRecord = {
  id: number
  author: Author
  success: boolean
  toolId: number | null
  note: string | null
  imageUrl: string | null
  createdAt: string
  post: { id: number; title: string }
}

export const useUserTried = (nickname: string) => useCursorList<TriedRecord>(['profile', nickname, 'tried'], `${userPath(nickname)}/tried`)

export type FollowKind = 'followers' | 'following'

export const useFollows = (nickname: string, kind: FollowKind) => useCursorList<Profile>(['follows', nickname, kind], `${userPath(nickname)}/${kind}`)

export type ProfileInput = { nickname?: string; bio?: string; profileImageUrl?: string; toolIds?: number[] }

export function updateProfile(input: ProfileInput) {
  return api<Profile>('/users/me', { method: 'PATCH', body: input })
}
