import { useInfiniteQuery } from '@tanstack/react-query'
import { api, type CursorPage } from '../../shared/api'
import type { TriedRecord } from '../user/api'

export type Tried = Omit<TriedRecord, 'recipeId' | 'recipeTitle'>
export type TriedInput = { success: boolean; toolId: number | null; note: string; imageUrl: string | null }

export const triedKey = (postId: number) => ['tried', postId] as const

export function useTriedList(postId: number) {
  return useInfiniteQuery({
    queryKey: triedKey(postId),
    queryFn: ({ pageParam, signal }) => api<CursorPage<Tried>>(`/posts/${postId}/tried`, { query: { cursor: pageParam, size: 5 }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
}

// 비운 값은 보내지 않는다
const body = (input: TriedInput, confirm?: boolean) => ({
  success: input.success,
  toolId: input.toolId ?? undefined,
  note: input.note.trim() || undefined,
  imageUrl: input.imageUrl ?? undefined,
  confirm,
})

export function createTried(postId: number, input: TriedInput, confirm?: boolean) {
  return api<Tried>(`/posts/${postId}/tried`, { method: 'POST', body: body(input, confirm) })
}

export function updateTried(id: number, input: TriedInput, confirm?: boolean) {
  return api<Tried>(`/tried/${id}`, { method: 'PATCH', body: body(input, confirm) })
}

export function deleteTried(id: number) {
  return api<void>(`/tried/${id}`, { method: 'DELETE' })
}
