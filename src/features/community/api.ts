import { api, useCursorList } from '../../shared/api'
import type { PostDetail } from '../post/detail'
import type { CommunityBoard, PostSummary } from '../post/types'

export const boardLabel: Record<CommunityBoard, string> = { FREE: '자유', AI_DEV: 'AI 개발', AI_PHILOSOPHY: 'AI 철학' }

export type CommunityPostInput = { board: CommunityBoard; title: string; body: string; imageUrls?: string[]; confirm?: boolean }
export type CommunityPostEdit = Omit<CommunityPostInput, 'board'>

export const communityPostsKey = (board?: CommunityBoard) => ['community', 'posts', board ?? 'all'] as const

export function useCommunityPosts(board?: CommunityBoard) {
  return useCursorList<PostSummary>(communityPostsKey(board), '/community/posts', true, { board })
}

export function createCommunityPost(input: CommunityPostInput) {
  return api<PostDetail>('/community/posts', { method: 'POST', body: input })
}

export function updateCommunityPost(id: number, { title, body, imageUrls, confirm }: CommunityPostEdit) {
  return api<PostDetail>(`/posts/${id}`, { method: 'PATCH', body: { title, body, imageUrls, confirm } })
}
