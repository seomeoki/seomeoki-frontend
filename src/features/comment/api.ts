import { useQuery } from '@tanstack/react-query'
import { api } from '../../shared/api'
import type { Author } from '../post/types'

// 답글이 남은 삭제 댓글은 removed가 true이고 작성자와 본문이 비어 있다
export type Comment = {
  id: number
  parentId: number | null
  author: Author | null
  body: string | null
  removed: boolean
  accepted: boolean
  createdAt: string
  updatedAt: string
  replies: Comment[]
}

export const commentsKey = (postId: number) => ['comments', postId] as const

export function useComments(postId: number) {
  return useQuery({ queryKey: commentsKey(postId), queryFn: ({ signal }) => api<Comment[]>(`/posts/${postId}/comments`, { signal }) })
}

export function createComment(postId: number, body: string, parentId: number | null, confirm?: boolean) {
  return api<Comment>(`/posts/${postId}/comments`, { method: 'POST', body: { body, parentId: parentId ?? undefined, confirm } })
}

export function updateComment(id: number, body: string, confirm?: boolean) {
  return api<Comment>(`/comments/${id}`, { method: 'PATCH', body: { body, confirm } })
}

export function deleteComment(id: number) {
  return api<void>(`/comments/${id}`, { method: 'DELETE' })
}

export function acceptComment(postId: number, commentId: number) {
  return api<void>(`/posts/${postId}/accepted-comment`, { method: 'PUT', body: { commentId } })
}

// 멘션 후보. 명세의 GET /users?q는 백엔드에 아직 없어 실패하면 빈 목록으로 본다
export async function searchNicknames(q: string, signal?: AbortSignal) {
  try {
    return await api<Author[]>('/users', { query: { q }, signal })
  } catch {
    return []
  }
}
