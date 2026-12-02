import type { ReactNode } from 'react'
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query'
import type { CursorPage } from '../../shared/api'
import { InfiniteList } from '../../shared/ui'
import { useTopics } from '../topic/api'
import { PostCard } from './PostCard'
import type { PostSummary } from './types'

type Props = {
  query: UseInfiniteQueryResult<InfiniteData<CursorPage<PostSummary>>>
  empty: ReactNode
  // 위에 따로 보여 준 글은 목록에서 뺀다
  excludeIds?: number[]
  noun?: string
}

// 글 카드 목록
export function PostList({ query, empty, excludeIds = [], noun }: Props) {
  const { data: topics } = useTopics()
  return (
    <InfiniteList
      query={query}
      empty={empty}
      noun={noun}
      filter={(post) => !excludeIds.includes(post.id)}
      renderItem={(post) => (
        <li key={post.id}>
          <PostCard post={post} pinned={post.pinned === true} topicName={topics?.find((t) => t.id === post.topicId)?.name} />
        </li>
      )}
    />
  )
}
