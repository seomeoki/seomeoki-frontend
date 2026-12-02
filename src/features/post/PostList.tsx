import { useEffect, useRef, type ReactNode } from 'react'
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query'
import { LoaderCircle, TriangleAlert } from 'lucide-react'
import type { CursorPage } from '../../shared/api'
import { Button } from '../../shared/ui'
import { useTopics } from '../topic/api'
import { PostCard } from './PostCard'
import type { PostSummary } from './types'
import styles from './PostList.module.css'

type Props = {
  query: UseInfiniteQueryResult<InfiniteData<CursorPage<PostSummary>>>
  empty: ReactNode
  // 위에 따로 보여 준 글은 목록에서 뺀다
  excludeIds?: number[]
}

// 글 카드 목록. 아래에 닿으면 다음 글을 불러오고 같은 일을 하는 단추도 둔다
export function PostList({ query, empty, excludeIds = [] }: Props) {
  const { data, isPending, isError, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } = query
  const { data: topics } = useTopics()
  const sentinel = useRef<HTMLDivElement>(null)
  const topicName = (id: number | null) => topics?.find((t) => t.id === id)?.name

  useEffect(() => {
    const node = sentinel.current
    if (!node || !hasNextPage || isFetchNextPageError) return
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && !isFetchingNextPage) fetchNextPage()
    }, { rootMargin: '200px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage])

  if (isPending) {
    return (
      <div aria-busy="true">
        <p className={styles.loading} role="status">
          <LoaderCircle aria-hidden className={styles.spin} />
          글을 불러오는 중이에요
        </p>
        {[0, 1, 2].map((i) => (
          <div key={i} className={styles.skeleton} aria-hidden>
            <span className={styles.short} />
            <span />
            <span className={styles.half} />
          </div>
        ))}
      </div>
    )
  }

  if (isError && !data) {
    return (
      <div className={styles.state} role="alert">
        <TriangleAlert aria-hidden />
        <p className="text-headline">글을 불러오지 못했어요</p>
        <p className={styles.description}>{error.message}</p>
        <Button variant="secondary" onClick={() => refetch()}>다시 시도</Button>
      </div>
    )
  }

  const posts = data.pages.flatMap((page) => page.items).filter((post) => !excludeIds.includes(post.id))
  if (posts.length === 0) return <>{empty}</>

  return (
    <>
      <ul className={styles.list}>
        {posts.map((post) => (
          <li key={post.id}>
            <PostCard post={post} topicName={topicName(post.topicId)} />
          </li>
        ))}
      </ul>
      {isFetchNextPageError ? (
        <div className={styles.moreError} role="alert">
          <TriangleAlert aria-hidden />
          <div>
            <p className="text-body-2-strong">다음 글을 불러오지 못했어요</p>
            <p>위에 있는 글은 그대로 볼 수 있어요</p>
            <Button variant="ghost" className={styles.retry} onClick={() => fetchNextPage()}>다시 시도</Button>
          </div>
        </div>
      ) : hasNextPage ? (
        <div ref={sentinel} className={styles.more}>
          <Button variant="ghost" loading={isFetchingNextPage} onClick={() => fetchNextPage()}>글 더 보기</Button>
        </div>
      ) : null}
    </>
  )
}
