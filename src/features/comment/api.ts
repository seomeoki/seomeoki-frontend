import { useQuery } from '@tanstack/react-query'
import { api } from '../../shared/api'
import type { Author } from '../post/types'

// 답글이 남은 삭제 댓글은 removed가 true이고 작성자와 본문이 비어 있다
export type Comment = {
  mentionedNicknames?: string[]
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

// 댓글이 달리는 곳. 글은 번호, 위키 문서는 slug
export type CommentTarget = number | { wikiSlug: string }

const commentsPath = (target: CommentTarget) =>
  typeof target === 'number' ? `/posts/${target}/comments` : `/wiki/${encodeURIComponent(target.wikiSlug)}/comments`

export const commentsKey = (target: CommentTarget) => ['comments', target] as const

export function useComments(target: CommentTarget) {
  return useQuery({ queryKey: commentsKey(target), queryFn: ({ signal }) => api<Comment[]>(commentsPath(target), { signal }) })
}

export function createComment(target: CommentTarget, body: string, parentId: number | null, confirm?: boolean) {
  return api<Comment>(commentsPath(target), { method: 'POST', body: { body, parentId: parentId ?? undefined, confirm } })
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
