import { useQuery } from '@tanstack/react-query'
import { api } from '../../shared/api'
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
  return useQuery({ queryKey: profileKey(nickname), queryFn: () => api<Profile>(`/users/${encodeURIComponent(nickname)}`) })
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
