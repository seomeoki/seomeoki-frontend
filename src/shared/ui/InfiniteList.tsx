import { useEffect, useRef, type ReactNode } from 'react'
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query'
import { LoaderCircle, TriangleAlert } from 'lucide-react'
import type { CursorPage } from '../api'
import { Button } from './Button'
import styles from './InfiniteList.module.css'

type Props<T> = {
  query: UseInfiniteQueryResult<InfiniteData<CursorPage<T>>>
  renderItem: (item: T) => ReactNode
  empty: ReactNode
  // 목록 이름. 불러오는 중과 실패 문구에 쓴다
  noun?: string
  filter?: (item: T) => boolean
  className?: string
  // 목록 중간에 끼워 넣을 항목. after번째 항목 뒤에 한 번만 넣는다
  insert?: { after: number; node: ReactNode }
}

// 마지막 글자에 받침이 있으면 을과 은, 없으면 를과 는을 붙인다
const hasFinal = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return code >= 0 && code <= 11171 && code % 28 !== 0
}
const objectParticle = (word: string) => (hasFinal(word) ? '을' : '를')
const topicParticle = (word: string) => (hasFinal(word) ? '은' : '는')

// 커서 목록. 아래에 닿으면 다음 쪽을 불러오고 같은 일을 하는 단추도 둔다
export function InfiniteList<T>({ query, renderItem, empty, noun = '글', filter, className, insert }: Props<T>) {
  const { data, isPending, isError, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } = query
  const sentinel = useRef<HTMLDivElement>(null)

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
          {noun}{objectParticle(noun)} 불러오는 중이에요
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
        <p className="text-headline">{noun}{objectParticle(noun)} 불러오지 못했어요</p>
        <p className={styles.description}>{error.message}</p>
        <Button variant="secondary" onClick={() => refetch()}>다시 시도</Button>
      </div>
    )
  }

  const items = data.pages.flatMap((page) => page.items).filter((item) => !filter || filter(item))
  if (items.length === 0) return <>{empty}</>

  return (
    <>
      <ul className={className ? `${styles.list} ${className}` : styles.list}>{items.map((item, i) => (
        insert && i === insert.after - 1
          ? [renderItem(item), <li key="inserted">{insert.node}</li>]
          : renderItem(item)
      ))}</ul>
      {isFetchNextPageError ? (
        <div className={styles.moreError} role="alert">
          <TriangleAlert aria-hidden />
          <div>
            <p className="text-body-2-strong">다음 {noun}{objectParticle(noun)} 불러오지 못했어요</p>
            <p>위에 있는 {noun}{topicParticle(noun)} 그대로 볼 수 있어요</p>
            <Button variant="ghost" className={styles.retry} onClick={() => fetchNextPage()}>다시 시도</Button>
          </div>
        </div>
      ) : hasNextPage ? (
        <div ref={sentinel} className={styles.more}>
          <Button variant="ghost" loading={isFetchingNextPage} onClick={() => fetchNextPage()}>{noun} 더 보기</Button>
        </div>
      ) : null}
    </>
  )
}
