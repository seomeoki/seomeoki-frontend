import { useInfiniteQuery } from '@tanstack/react-query'
import { api, type CursorPage } from '../../shared/api'
import type { DevStage } from './detail'
import type { PostSummary, PostType } from './types'

export type Feed = 'all' | 'following'
export type Sort = 'latest' | 'popular'
export type PostFilter = { feed: Feed; sort: Sort; type?: PostType; topic?: string; devStage?: DevStage; unanswered?: boolean; size?: number }

export function usePostList(filter: PostFilter, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['posts', filter],
    queryFn: ({ pageParam, signal }) =>
      api<CursorPage<PostSummary>>('/posts', { query: { ...filter, cursor: pageParam, size: filter.size ?? 20 }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
  })
}
