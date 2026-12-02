import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api, type CursorPage } from '../../shared/api'
import type { PostSummary, PostType } from './types'

export type Feed = 'all' | 'following'
export type Sort = 'latest' | 'popular'
export type PostFilter = { feed: Feed; sort: Sort; type?: PostType; topic?: string }

export function usePostList(filter: PostFilter, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['posts', filter],
    queryFn: ({ pageParam, signal }) =>
      api<CursorPage<PostSummary>>('/posts', { query: { ...filter, cursor: pageParam, size: 20 }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
  })
}

// 운영자 고정 글. 서버가 pinned 값을 주는 글만 고정으로 보여 준다
export function usePinnedPosts(enabled: boolean) {
  return useQuery({
    queryKey: ['posts', 'pinned'],
    queryFn: () => api<CursorPage<PostSummary>>('/posts', { query: { pinned: true, size: 3 } }),
    select: (page) => page.items.filter((post) => post.pinned === true),
    enabled,
  })
}
