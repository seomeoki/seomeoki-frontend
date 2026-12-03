import { Check, Clock, Heart, ImageIcon, MessageCircle, Pin, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { timeAgo } from '../../shared/lib/time'
import { Tag } from '../../shared/ui'
import { AuthorLine } from '../user/AuthorLine'
import { boardLabel } from '../community/api'
import { difficultyLabel, postTypeLabel, type PostSummary } from './types'
import styles from './PostCard.module.css'

type Props = {
  post: PostSummary
  topicName?: string
  // 운영자 고정 글로 보여 줄 때
  pinned?: boolean
}

// 홈, 주제별 공간, 프로필, 검색 결과가 함께 쓰는 글 카드
export function PostCard({ post, topicName, pinned }: Props) {
  const community = post.space === 'COMMUNITY'
  const recipe = !community && post.type === 'RECIPE' ? post.recipe : null
  const question = !community && post.type === 'QUESTION'
  const showPinned = !community && pinned
  const tools = (post.tools ?? []).filter((tool) => tool.name)
  return (
    <article className={styles.card} aria-labelledby={`post-${post.id}`}>
      <AuthorLine author={post.author} meta={showPinned ? '운영자 고정' : timeAgo(post.createdAt)} />
      <div className={styles.tags}>
        {showPinned && <Tag kind="neutral" icon={<Pin aria-hidden />}>고정 글</Tag>}
        <Tag kind="neutral">{community ? (post.board ? boardLabel[post.board] : 'AI 커뮤니티') : postTypeLabel[post.type]}</Tag>
        {question && post.answered && <Tag kind="success" icon={<Check aria-hidden />}>채택됨</Tag>}
        {question && !post.answered && <Tag kind="warning" icon={<Clock aria-hidden />}>답변 대기</Tag>}
        {recipe?.staleStatus === 'NEEDS_RECHECK' && <Tag kind="warning" icon={<TriangleAlert aria-hidden />}>다시 확인 필요</Tag>}
        {recipe?.staleStatus === 'MAY_NOT_WORK' && <Tag kind="error" icon={<TriangleAlert aria-hidden />}>지금은 안 될 수 있음</Tag>}
        {!community && topicName && <Tag>{topicName}</Tag>}
      </div>
      <div className={styles.body}>
        <div className={styles.text}>
          <h2 id={`post-${post.id}`} className={styles.title}>
            <Link to={community ? `/community/posts/${post.id}` : `/posts/${post.id}`} className={styles.link}>{post.title || post.excerpt.slice(0, 60)}</Link>
          </h2>
          {!question && post.title && <p className={styles.excerpt}>{recipe?.summary || post.excerpt}</p>}
        </div>
        {post.thumbnailUrl && (
          <span className={styles.thumb}>
            <img src={post.thumbnailUrl} alt="" loading="lazy" />
            <ImageIcon aria-hidden />
          </span>
        )}
      </div>
      {recipe && (
        <div className={styles.tags}>
          {tools.map((tool) => <Tag key={tool.id} kind="neutral">{tool.name}</Tag>)}
          <Tag kind="neutral">{difficultyLabel[recipe.difficulty]}</Tag>
        </div>
      )}
      <p className={styles.stats}>
        <span><Heart aria-hidden />좋아요 {post.likeCount}</span>
        {recipe && <span><Check aria-hidden />써봤어요 {recipe.triedSuccessCount}</span>}
        <span><MessageCircle aria-hidden />{question ? '답변' : '댓글'} {post.commentCount}</span>
      </p>
    </article>
  )
}
