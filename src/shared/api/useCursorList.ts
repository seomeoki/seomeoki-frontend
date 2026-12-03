import { useInfiniteQuery } from '@tanstack/react-query'
import { api } from './client'
import type { CursorPage } from './types'

export function useCursorList<T>(key: readonly unknown[], path: string, enabled = true, filters: Record<string, string | undefined> = {}) {
  return useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam, signal }) => api<CursorPage<T>>(path, { query: { ...filters, cursor: pageParam, size: 20 }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
  })
}
