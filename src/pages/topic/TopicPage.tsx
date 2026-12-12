import { ArrowLeft, ChevronRight, Pencil, TriangleAlert } from 'lucide-react'
import { useRef } from 'react'
import { Link, useParams } from 'react-router'
import { DEV_STAGES, POST_TYPES, PostCard, PostList, devStageLabel, postTypeLabel, useListFilter, usePostList, type PostSummary } from '../../features/post'
import { topicDescription, useTopics, useTopicSpace, type TopicSpace } from '../../features/topic/api'
import { AuthorLine } from '../../features/user'
import { ApiError } from '../../shared/api'
import { timeAgo } from '../../shared/lib/time'
import { Button, Chip, buttonClass, iconButtonClass } from '../../shared/ui'
import NotFoundPage from '../not-found/NotFoundPage'
import styles from './TopicPage.module.css'

// ponytail: 글이 이 수보다 적으면 글이 적은 공간으로 본다. 기준이 정해지면 바꾼다
const FEW_POSTS = 3

export default function TopicPage() {
  const { slug = '' } = useParams()
  const space = useTopicSpace(slug)

  if (space.isPending) {
    return (
      <div className={styles.status} aria-busy="true">
        <p role="status">주제를 불러오는 중이에요</p>
        {[0, 1, 2].map((i) => <div key={i} className={styles.skeleton} aria-hidden />)}
      </div>
    )
  }
  if (space.isError) {
    if (space.error instanceof ApiError && space.error.status === 404) return <NotFoundPage />
    return (
      <div className={styles.status} role="alert">
        <TriangleAlert aria-hidden />
        <p className="text-headline">주제를 불러오지 못했어요</p>
        <p className={styles.lead}>{space.error.message}</p>
        <Button variant="secondary" onClick={() => space.refetch()}>다시 시도</Button>
      </div>
    )
  }
  return <TopicSpaceView space={space.data} />
}

function TopicSpaceView({ space }: { space: TopicSpace }) {
  const { topic } = space
  const { sort, type, devStage: selectedStage, update } = useListFilter()
  const stageGroup = useRef<HTMLDivElement>(null)
  const development = topic.slug === 'development'
  const devStage = development ? selectedStage : undefined
  const list = usePostList({ feed: 'all', sort, type, topic: topic.slug, devStage })
  const firstPage = list.data?.pages[0]
  const postCount = firstPage && !type && !devStage && !firstPage.nextCursor ? firstPage.items.length : undefined
  const few = postCount !== undefined && postCount < FEW_POSTS

  return (
    <section className={styles.page} data-wide>
      <title>{`${topic.name} | 써머키`}</title>
      <header className={styles.header}>
        <Link to="/topics" className={`${iconButtonClass} ${styles.back}`} aria-label="주제 목록으로">
          <ArrowLeft aria-hidden />
        </Link>
        <h1 className="text-title-2">{topic.name}</h1>
      </header>
      {topicDescription[topic.slug] && <p className={styles.lead}>{topicDescription[topic.slug]}</p>}

      {development && (
        <div ref={stageGroup} role="group" aria-label="개발 단계" className={`${styles.types} ${styles.stages}`}>
          <Chip selected={!devStage} aria-label="모든 개발 단계" onClick={() => update('devStage')}>전체</Chip>
          {DEV_STAGES.map((stage) => (
            <Chip key={stage} selected={devStage === stage} onClick={() => update('devStage', stage)}>
              {devStageLabel[stage]}
            </Chip>
          ))}
        </div>
      )}

      {few && (
        <div className={styles.invite}>
          <p className="text-headline">{postCount === 0 ? `${topic.name} 주제에는 아직 글이 없어요` : `${topic.name} 주제에는 아직 글이 ${postCount}개뿐이에요`}</p>
          <p className={styles.lead}>어떤 일에 AI를 어떻게 썼는지 올려 주면 다음 사람이 훨씬 편해져요</p>
          <Link to={`/write?topic=${encodeURIComponent(topic.slug)}`} className={buttonClass('primary')}>
            <Pencil aria-hidden />
            {topic.name} 주제로 첫 글 쓰기
          </Link>
        </div>
      )}

      <div className={styles.columns}>
        <div className={styles.main}>
          {!devStage && space.popularRecipes.length > 0 && (
            <PostSection className={styles.first} title="인기 레시피" more={`?type=RECIPE&sort=popular`} posts={space.popularRecipes} topicName={topic.name} />
          )}

          <section aria-labelledby="topic-posts" className={`${styles.section} ${styles.posts}`}>
            <h2 id="topic-posts" className={`text-title-3 ${styles.sectionTitle}`}>{devStage ? `${devStageLabel[devStage]} 단계 글` : '이 주제의 글'}</h2>
            <div className={styles.toolbar}>
              <div className={styles.types} role="group" aria-label="글 유형">
                <Chip selected={!type} onClick={() => update('type')}>전체</Chip>
                {POST_TYPES.map((value) => (
                  <Chip key={value} selected={type === value} onClick={() => update('type', value)}>{postTypeLabel[value]}</Chip>
                ))}
              </div>
              <div className={styles.sorts} role="group" aria-label="정렬">
                {(['latest', 'popular'] as const).map((value) => (
                  <button key={value} type="button" className={styles.sort} aria-pressed={sort === value} onClick={() => update('sort', value === 'popular' ? value : undefined)}>
                    {value === 'latest' ? '최신' : '인기'}
                  </button>
                ))}
              </div>
            </div>
            {devStage && (
              <Button variant="ghost" className={styles.clearStage} onClick={() => {
                update('devStage')
                stageGroup.current?.querySelector('button')?.focus()
              }}>단계 필터 지우기</Button>
            )}
            <PostList
              query={list}
              withAd
              empty={
                <p className={styles.empty}>
                  {devStage ? `${devStageLabel[devStage]} 단계에 해당하는 글이 없어요` : type ? `이 주제에 올라온 ${postTypeLabel[type]} 글이 아직 없어요` : '이 주제에 올라온 글이 아직 없어요'}
                </p>
              }
            />
          </section>

          {few && <PopularEverywhere className={styles.last} />}
        </div>

        {!devStage && <aside className={styles.aside} aria-label={`${topic.name} 주제 모아 보기`}>
          {space.unansweredQuestions.length > 0 && (
            <section aria-labelledby="topic-questions" className={styles.card}>
              <div className={styles.cardHead}>
                <h2 id="topic-questions" className="text-headline">답변을 기다리는 질문</h2>
                <Link to="?type=QUESTION" className={styles.more}>전체 보기</Link>
              </div>
              <ul className={styles.plain}>
                {space.unansweredQuestions.map((post) => (
                  <li key={post.id} className={styles.question}>
                    <Link to={`/posts/${post.id}`} className={styles.questionTitle}>{post.title}</Link>
                    <span className={styles.meta}>{timeAgo(post.createdAt)}, 답변 {post.commentCount}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {space.activePeople.length > 0 && (
            <section aria-labelledby="topic-people" className={styles.card}>
              <h2 id="topic-people" className={`text-headline ${styles.cardHead}`}>활발한 사람</h2>
              <ul className={styles.plain}>
                {space.activePeople.map(({ user, postCount: count }) => (
                  <li key={user.id ?? user.nickname} className={styles.person}>
                    <AuthorLine author={user} meta={`최근 30일 글 ${count}개`} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {space.wikiDocuments.some((doc) => doc.slug && doc.title) && (
            <section aria-labelledby="topic-wiki" className={styles.card}>
              <div className={styles.cardHead}>
                <h2 id="topic-wiki" className="text-headline">관련 위키 문서</h2>
                <Link to="/wiki" className={styles.more}>위키로 가기</Link>
              </div>
              <ul className={styles.plain}>
                {space.wikiDocuments.filter((doc) => doc.slug && doc.title).map((doc) => (
                  <li key={doc.slug}>
                    <Link to={`/wiki/${encodeURIComponent(doc.slug!)}`} className={styles.wiki}>
                      {doc.title}
                      <ChevronRight aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>}
      </div>
    </section>
  )
}

function PostSection({ title, more, posts, topicName, className }: { title: string; more: string; posts: PostSummary[]; topicName?: string; className?: string }) {
  const { data: topics } = useTopics()
  const id = `section-${title}`
  return (
    <section aria-labelledby={id} className={`${styles.section} ${className ?? ''}`}>
      <div className={styles.sectionHead}>
        <h2 id={id} className="text-title-3">{title}</h2>
        <Link to={more} className={styles.more}>전체 보기</Link>
      </div>
      <ul className={styles.plain}>
        {posts.map((post) => (
          <li key={post.id}>
            <PostCard post={post} topicName={topicName ?? topics?.find((t) => t.id === post.topicId)?.name} />
          </li>
        ))}
      </ul>
    </section>
  )
}

// 글이 적은 공간에서는 전체 인기 글을 함께 보여 준다
function PopularEverywhere({ className }: { className?: string }) {
  const popular = usePostList({ feed: 'all', sort: 'popular' })
  const posts = popular.data?.pages[0]?.items.slice(0, 5) ?? []
  if (posts.length === 0) return null
  return <PostSection className={className} title="전체에서 인기 있는 글" more="/?sort=popular" posts={posts} />
}
