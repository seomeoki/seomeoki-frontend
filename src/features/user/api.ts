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

// 사람 카드. 팔로워 목록과 사람 추천이 함께 쓴다
export type Person = { user: Author; bio: string | null; following: boolean }

// 최근 활동이 많은 회원. 목록 형식 없이 최대 10명 배열로 온다
export function useRecommendedPeople() {
  return useQuery({ queryKey: ['users', 'recommended'], queryFn: () => api<Person[]>('/users/recommended') })
}

// 동의 화면을 거쳐야 부르므로 agreed는 늘 true다
export function saveOnboarding(input: OnboardingInput) {
  return api<Profile>('/users/me/onboarding', { method: 'PUT', body: { ...input, agreed: true } })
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

// 써봤어요 응답에 레시피 id와 제목을 더한 기록
export type TriedRecord = {
  id: number
  author: Author
  success: boolean
  toolId: number | null
  note: string | null
  imageUrl: string | null
  createdAt: string
  recipeId: number
  recipeTitle: string | null
}

export const useUserTried = (nickname: string) => useCursorList<TriedRecord>(['profile', nickname, 'tried'], `${userPath(nickname)}/tried`)

export type FollowKind = 'followers' | 'following'

export const useFollows = (nickname: string, kind: FollowKind) => useCursorList<Person>(['follows', nickname, kind], `${userPath(nickname)}/${kind}`)

export type ProfileInput = { nickname?: string; bio?: string; profileImageUrl?: string; toolIds?: number[]; topicIds?: number[] }

export function updateProfile(input: ProfileInput) {
  return api<Profile>('/users/me', { method: 'PATCH', body: input })
}
