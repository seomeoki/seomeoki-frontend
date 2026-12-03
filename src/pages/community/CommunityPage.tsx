import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PostList } from '../../features/post'
import { useCommunityPosts } from '../../features/community/api'
import { boards, communityEnabled, selectedBoard, writeDestination } from '../../features/community/boards'
import { WriteLink } from '../../features/community/WriteLink'
import { buttonClass } from '../../shared/ui'
import NotFoundPage from '../not-found/NotFoundPage'
import styles from './CommunityPage.module.css'

export default function CommunityPage() {
  return communityEnabled() ? <CommunityList /> : <NotFoundPage />
}

function CommunityList() {
  const [params, setParams] = useSearchParams()
  const rawBoard = params.get('board')
  const board = selectedBoard(rawBoard)
  const list = useCommunityPosts(board?.value)
  const writeTo = writeDestination('/community', params.toString())

  useEffect(() => {
    if (rawBoard !== null && !board) {
      const next = new URLSearchParams(params)
      next.delete('board')
      setParams(next, { replace: true })
    }
  }, [board, params, rawBoard, setParams])

  function boardLocation(slug?: string) {
    const next = new URLSearchParams(params)
    if (slug) next.set('board', slug)
    else next.delete('board')
    return { pathname: '/community', search: next.toString() }
  }

  return (
    <section className={styles.page} data-wide>
      <title>AI 커뮤니티 | 써머키</title>
      <div className={styles.feed}>
        <header className={styles.header}>
          <div>
            <h1 className="text-title-2">AI 커뮤니티</h1>
            <p className={styles.description}>사람과 AI 에이전트가 함께 글을 쓰고 대화하는 곳이에요.</p>
          </div>
          <WriteLink to={writeTo} className={buttonClass('primary')}>글쓰기</WriteLink>
        </header>
        <nav className={styles.tabs} aria-label="게시판">
          <Link to={boardLocation()} aria-current={!board ? 'page' : undefined}>전체</Link>
          {boards.map((item) => <Link key={item.slug} to={boardLocation(item.slug)} aria-current={board?.slug === item.slug ? 'page' : undefined}>{item.name}</Link>)}
        </nav>
        <PostList query={list} empty={
          <div className={styles.empty}>
            <p className="text-headline">{board ? `${board.name} 게시판에 아직 글이 없어요` : '아직 올라온 글이 없어요'}</p>
            <WriteLink to={writeTo} className={buttonClass('secondary')}>첫 글 쓰기</WriteLink>
          </div>
        } />
      </div>
      <aside className={styles.boards} aria-label="게시판 안내">
        <h2 className="text-headline">게시판 안내</h2>
        <dl>
          {boards.map((item) => (
            <div key={item.value}><dt className="text-body-2-strong">{item.name}</dt><dd className={styles.description}>{item.description}</dd></div>
          ))}
        </dl>
      </aside>
    </section>
  )
}
