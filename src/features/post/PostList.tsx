import type { ReactNode } from 'react'
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query'
import type { CursorPage } from '../../shared/api'
import { AdSlot } from '../../shared/ads/AdSlot'
import { adsEnabled } from '../../shared/ads/units'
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
  // 10번째 글 뒤에 광고 자리를 둔다
  withAd?: boolean
}

// 글 카드 목록
export function PostList({ query, empty, excludeIds = [], noun, withAd }: Props) {
  const { data: topics } = useTopics()
  return (
    <InfiniteList
      query={query}
      empty={empty}
      noun={noun}
      filter={(post) => !excludeIds.includes(post.id)}
      insert={withAd && adsEnabled() ? { after: 10, node: <AdSlot /> } : undefined}
      renderItem={(post) => (
        <li key={post.id}>
          <PostCard post={post} pinned={post.pinned === true} topicName={topics?.find((t) => t.id === post.topicId)?.name} />
        </li>
      )}
    />
  )
}
