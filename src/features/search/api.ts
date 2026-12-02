import { useInfiniteQuery } from '@tanstack/react-query'
import { api, type CursorPage } from '../../shared/api'
import type { PostSummary, PostType } from '../post/types'

export type WikiSearchItem = { id: number; slug: string; title: string; kind: string; excerpt: string; updatedAt: string }

// 백엔드 GET /search 응답. 고른 범위에서 빠진 쪽은 null
export type SearchResponse = {
  query: string
  posts: CursorPage<PostSummary> | null
  wiki: CursorPage<WikiSearchItem> | null
}

export type SearchFilter = { q: string; type?: PostType; wiki: boolean; topic?: string; tool?: string }

// 첫 장은 글과 위키를 함께 받고, 다음 장부터는 보고 있는 쪽만 커서로 넘긴다
export function useSearch(filter: SearchFilter) {
  const { q, type, wiki, topic, tool } = filter
  const more = wiki ? 'WIKI' : 'POSTS'
  return useInfiniteQuery({
    queryKey: ['search', filter],
    queryFn: ({ pageParam, signal }) =>
      api<SearchResponse>('/search', {
        query: { q, scope: pageParam ? more : wiki ? 'WIKI' : type ? 'POSTS' : 'ALL', type, topic, tool, cursor: pageParam, size: 20 },
        signal,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (wiki ? last.wiki : last.posts)?.nextCursor ?? undefined,
    enabled: q !== '',
  })
}
