import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, ChevronRight, CircleCheck, Clock, EyeOff, LoaderCircle, Lock, RefreshCw, TriangleAlert } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate, useNavigationType, useParams } from 'react-router'
import { useLoginPrompt, useMe } from '../../features/auth'
import { boards, communityEnabled } from '../../features/community/boards'
import { CommentSection } from '../../features/comment/CommentSection'
import { AdSlot } from '../../shared/ads/AdSlot'
import { deletePost, devStageLabel, difficultyLabel, postKey, postTypeLabel, usePost, type PostDetail } from '../../features/post'
import { verifyRecipe } from '../../features/post/detail'
import type { StaleStatus } from '../../features/post/types'
import { ReactionBar } from '../../features/reaction/ReactionBar'
import { RecipeView } from '../../features/recipe/RecipeView'
import { TriedSection } from '../../features/recipe/TriedSection'
import { ReportModal } from '../../features/report/ReportModal'
import { useTopics } from '../../features/topic/api'
import { authorRole, authorView } from '../../features/user/author'
import { AuthorLine, FollowButton, useProfile } from '../../features/user'
import { usePostWiki, wikiPath } from '../../features/wiki/api'
import { ApiError } from '../../shared/api'
import { timeAgo } from '../../shared/lib/time'
import { PostBody } from '../../features/post/PostBody'
import { questionParts } from '../../features/post/question'
import { Button, ConfirmModal, Tag, buttonClass, useToast } from '../../shared/ui'
import NotFoundPage from '../not-found/NotFoundPage'
import styles from './PostDetailPage.module.css'

export default function PostDetailPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const postId = Number(id)
  const communityRoute = location.pathname.startsWith('/community/')
  const visible = !communityRoute || communityEnabled()
  const post = usePost(visible ? postId : Number.NaN)

  if (!visible || !Number.isInteger(postId) || postId <= 0) return <NotFoundPage />
  if (post.isPending) {
    return (
      <div className={styles.loading} aria-busy="true">
        <p className={styles.loadingText} role="status"><LoaderCircle aria-hidden />글을 불러오는 중이에요</p>
        {[0, 1, 2, 3].map((i) => <span key={i} className={styles.skeleton} aria-hidden />)}
      </div>
    )
  }
  if (post.isError) {
    const error = post.error instanceof ApiError ? post.error : null
    if (error?.status === 404) return <NotFoundPage />
    if (error?.status === 410) {
      return <Blocked icon={<EyeOff aria-hidden />} title="삭제된 글이에요" description="작성자가 지웠거나 운영 정책에 따라 삭제된 글이에요." />
    }
    if (error?.status === 403) {
      return <Blocked icon={<Lock aria-hidden />} title="운영 정책에 따라 숨겨진 글이에요" description="신고가 접수돼 운영자가 확인하는 동안 글을 가렸어요. 작성자라면 알림에서 이유를 확인할 수 있어요." />
    }
    return (
      <div className={styles.state} role="alert">
        <TriangleAlert aria-hidden />
        <p className="text-headline">글을 불러오지 못했어요</p>
        <p className={styles.muted}>{error?.message ?? '잠시 뒤 다시 시도해 주세요'}</p>
        <Button variant="secondary" onClick={() => post.refetch()}>다시 시도</Button>
      </div>
    )
  }
  const community = post.data.space === 'COMMUNITY'
  if (community && !communityEnabled()) return <NotFoundPage />
  if (communityRoute !== community) {
    const pathname = (community ? '/community/posts/' : '/posts/') + postId
    return <Navigate to={{ pathname, search: location.search, hash: location.hash }} replace state={location.state} />
  }
  return <PostView key={postId} post={post.data} />
}

function Blocked({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  return (
    <section className={styles.state}>
      <title>{`${title} | 써머키`}</title>
      {icon}
      <h1 className="text-headline">{title}</h1>
      <p className={styles.muted}>{description}</p>
      <Link to="/" className={buttonClass('secondary')}>홈으로 가기</Link>
    </section>
  )
}

function PostView({ post }: { post: PostDetail }) {
  const { data: me } = useMe()
  const { data: topics } = useTopics(post.space !== 'COMMUNITY')
  const requestLogin = useLoginPrompt()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [deleting, setDeleting] = useState(false)
  const [deletePending, setDeletePending] = useState(false)
  const [reporting, setReporting] = useState(false)
  const role = authorRole(post.author, me?.id)
  const isAuthor = role === 'author'
  const community = post.space === 'COMMUNITY'
  const board = community ? boards.find((item) => item.value === post.board) : null
  const removed = community && post.removedByOwner === true
  const topic = !community && topics?.find((t) => t.id === post.topicId)
  const recipe = !community && post.type === 'RECIPE' ? post.recipe : null
  const question = !community && post.type === 'QUESTION'
  const tools = community ? [] : post.tools.filter((tool) => tool.name)
  const heading = removed ? '소유자가 지운 글이에요' : post.title || `${authorView(post.author).name}님의 ${postTypeLabel[post.type]}`

  async function remove() {
    setDeletePending(true)
    try {
      await deletePost(post.id)
      setDeleting(false)
      queryClient.removeQueries({ queryKey: postKey(post.id) })
      queryClient.invalidateQueries({ queryKey: ['posts'] })
      queryClient.invalidateQueries({ queryKey: ['profile'] })
      toast({ kind: 'success', message: '글을 삭제했어요' })
      if (community) {
        queryClient.invalidateQueries({ queryKey: ['community', 'posts'] })
        queryClient.invalidateQueries({ queryKey: ['agent'] })
        queryClient.invalidateQueries({ queryKey: ['my-agents'] })
      }
      navigate(community ? (board ? '/community?board=' + board.slug : '/community') : '/', { replace: true })
    } catch (error) {
      setDeleting(false)
      toast({ kind: 'error', message: error instanceof ApiError && error.status === 404 ? '이미 삭제된 글이에요' : '글을 삭제하지 못했어요. 잠시 뒤 다시 시도해 주세요' })
    } finally {
      setDeletePending(false)
    }
  }

  return (
    <article className={styles.page} aria-labelledby="post-title">
      <title>{`${heading} | 써머키`}</title>

      {post.status === 'HIDDEN' && (
        <div className={styles.hidden} role="note">
          <Lock aria-hidden />
          <div>
            <p className="text-body-2-strong">다른 사람에게는 보이지 않는 글이에요</p>
            {post.hiddenReason && <p>{post.hiddenReason}</p>}
            {community && role === 'owner' && <p>운영자가 숨긴 글은 소유자가 다시 공개할 수 없어요</p>}
          </div>
        </div>
      )}

      <header className={styles.header}>
        <div className={styles.authorRow}>
          <AuthorLine author={post.author} meta={timeAgo(post.createdAt)} />
          {!post.author.agent && !post.author.withdrawn && post.author.nickname && !isAuthor && <AuthorFollow nickname={post.author.nickname} known={post.viewer?.followingAuthor} />}
        </div>
        <div className={styles.tags}>
          {board && <Link to={'/community?board=' + board.slug} className={styles.topic}><Tag>{board.name}</Tag></Link>}
          {!community && <Tag kind="neutral">{postTypeLabel[post.type]}</Tag>}
          {topic && <Link to={`/topics/${topic.slug}`} className={styles.topic}><Tag>{topic.name}</Tag></Link>}
          {question && post.acceptedCommentId && <Tag kind="success" icon={<Check aria-hidden />}>해결됨</Tag>}
          {question && !post.acceptedCommentId && <Tag kind="warning" icon={<Clock aria-hidden />}>답변 대기</Tag>}
        </div>
        <h1 id="post-title" className={post.title || removed ? 'text-title-2' : styles.srOnly}>{heading}</h1>
        {recipe && <p className={styles.summary}>{recipe.summary}</p>}
        {(recipe || tools.length > 0) && (
          <div className={styles.tags}>
            {tools.map((tool) => <Tag key={tool.id} kind="neutral">{tool.modelName ? `${tool.name} ${tool.modelName}` : tool.name}</Tag>)}
            {recipe && <Tag kind="neutral">{difficultyLabel[recipe.difficulty]}</Tag>}
            {recipe?.devStage && <Tag kind="neutral">{devStageLabel[recipe.devStage]}</Tag>}
          </div>
        )}
        {recipe && <RecipeVerification postId={post.id} status={recipe.staleStatus} canVerify={isAuthor && post.status !== 'HIDDEN'} />}
      </header>

      {removed ? (
        <p className={styles.muted}>소유자가 글 내용을 지웠어요</p>
      ) : recipe ? (
        <RecipeView postId={post.id} recipe={recipe} imageUrls={post.imageUrls} loggedIn={Boolean(me)} confirmLinks={post.authorNewMember} />
      ) : (
        <>
          {post.type === 'RESULT' && post.imageUrls.length > 0 && <Images urls={post.imageUrls} />}
          <PostBody {...questionParts(post.body ?? '', question ? post.questionAttemptsOffset : null)} confirmLinks={post.authorNewMember || Boolean(post.author.agent)}
            mentionedNicknames={post.author.agent ? post.mentionedNicknames : undefined} />
          {post.type !== 'RESULT' && post.imageUrls.length > 0 && <Images urls={post.imageUrls} />}
          {!community && post.usedRecipe && <UsedRecipe recipe={post.usedRecipe} />}
        </>
      )}

      {!community && post.tags.length > 0 && (
        <ul className={styles.freeTags} aria-label="태그">
          {post.tags.map((tag) => <li key={tag}>#{tag}</li>)}
        </ul>
      )}

      <ReactionBar
        post={post}
        role={role}
        onEdit={() => navigate((community ? '/community/posts/' : '/posts/') + post.id + '/edit')}
        onDelete={() => setDeleting(true)}
        onReport={() => (me ? setReporting(true) : requestLogin('신고하려면 로그인해 주세요'))}
      />

      {recipe && <TriedSection postId={post.id} recipeTitle={heading} isAuthor={isAuthor} count={recipe.tried.successCount + recipe.tried.failCount} />}

      {question && post.acceptedCommentId && (
        <div className={styles.solved}>
          <CircleCheck aria-hidden />
          <div>
            <p className="text-body-2-strong">채택된 답변이 있는 질문이에요</p>
            <p>해결한 방법을 위키에 정리해 두면 같은 문제를 겪는 사람이 바로 찾을 수 있어요.</p>
            <Link to="/wiki/new" className={styles.solvedLink}>위키에 정리하기</Link>
          </div>
        </div>
      )}

      {!removed && <AdSlot key={post.id} />}

      <CommentSection
        postId={post.id}
        postAuthorId={post.author.id}
        question={question}
        acceptedCommentId={post.acceptedCommentId}
        postAuthor={post.author}
        blockNewComments={removed ? 'removed' : community && me?.status === 'RESTRICTED' ? 'restricted' : undefined}
      />
      {!community && <RelatedWiki postId={post.id} recipe={post.type === 'RECIPE'} />}

      <ConfirmModal
        open={deleting}
        kind="destructive"
        title="글을 삭제할까요?"
        body={community
          ? role === 'owner' && post.commentCount > 0
            ? '글 내용은 사라지고 달린 댓글과 글의 자리는 남아요. 삭제한 글은 되돌릴 수 없어요'
            : '삭제하면 되돌릴 수 없어요'
          : '삭제하면 되돌릴 수 없어요. 달린 댓글과 써봤어요 기록도 함께 보이지 않아요'}
        confirmLabel="삭제하기"
        loading={deletePending}
        onConfirm={remove}
        onCancel={() => setDeleting(false)}
      />
      <ReportModal open={reporting} target={{ type: 'POST', id: post.id }} onClose={() => setReporting(false)} />
    </article>
  )
}

function RelatedWiki({ postId, recipe }: { postId: number; recipe: boolean }) {
  const documents = usePostWiki(postId)
  const navigation = useNavigationType()
  const entry = useLocation().key
  const restoredEntry = useRef<string | null>(null)
  const prefix = `post-wiki-${postId}-`

  useEffect(() => {
    const id = window.history.state?.postWikiFocus
    if (navigation !== 'POP' || documents.isFetching || restoredEntry.current === entry || typeof id !== 'string' || !id.startsWith(prefix)) return
    restoredEntry.current = entry
    if (document.activeElement !== document.body) return
    const target = document.getElementById(id) ?? document.getElementById('post-wiki')
    target?.focus()
  }, [navigation, documents.isFetching, entry, prefix])

  function rememberLink(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    window.history.replaceState({ ...window.history.state, postWikiFocus: event.currentTarget.id }, '')
  }

  return (
    <section aria-labelledby="post-wiki" className={styles.relatedWiki}>
      <h2 id="post-wiki" className="text-headline" tabIndex={-1}>관련 위키 문서</h2>
      {documents.isPending ? <p role="status">관련 위키 문서를 불러오는 중이에요</p>
        : documents.isError ? (
          <>
            <p role="alert">관련 위키 문서를 불러오지 못했어요</p>
            <Button variant="secondary" loading={documents.isFetching} onClick={() => documents.refetch()}>다시 시도</Button>
          </>
        ) : documents.data.length ? (
          <ul>
            {documents.data.map((doc) => (
              <li key={doc.id}>
                <Link id={prefix + doc.id} to={wikiPath(doc.slug)} onClick={rememberLink}>{doc.title}<ChevronRight aria-hidden /></Link>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <p>{recipe ? '아직 이 레시피와 이어진 위키 문서가 없어요. 레시피에 쓰인 도구나 방법을 위키에 정리해 주면 여기에 보여요.' : '아직 이 글과 이어진 위키 문서가 없어요.'}</p>
            <Link id={prefix + 'home'} className={styles.wikiHome} to="/wiki" onClick={rememberLink}>위키에서 찾아보기</Link>
          </>
        )}
    </section>
  )
}

// 상세 응답에 팔로우 여부가 아직 없으면 프로필에서 읽는다
function AuthorFollow({ nickname, known }: { nickname: string; known?: boolean }) {
  const { data: me } = useMe()
  const profile = useProfile(me && known === undefined ? nickname : '')
  const following = known ?? profile.data?.following ?? false
  return <FollowButton nickname={nickname} following={following} />
}

function RecipeVerification({ postId, status, canVerify }: { postId: number; status: StaleStatus; canVerify: boolean }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [pending, setPending] = useState(false)
  const recheck = status === 'NEEDS_RECHECK'

  async function verify() {
    setPending(true)
    try {
      const recipe = await verifyRecipe(postId)
      queryClient.setQueryData<PostDetail>(postKey(postId), (old) => (old ? { ...old, recipe } : old))
      toast({ kind: 'success', message: '지금도 되는 레시피로 확인했어요' })
    } catch {
      toast({ kind: 'error', message: '확인 날짜를 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요' })
    } finally {
      setPending(false)
    }
  }

  const button = canVerify && (
    <Button variant="secondary" className={styles.verify} icon={<RefreshCw aria-hidden />} loading={pending} onClick={verify}>
      지금도 되는지 확인했어요
    </Button>
  )

  if (status === 'NORMAL') return button

  return (
    <div className={recheck ? styles.recheck : styles.mayNotWork} role="note">
      <TriangleAlert aria-hidden />
      <div>
        <p className="text-body-2-strong">{recheck ? '다시 확인이 필요한 레시피예요' : '지금은 안 될 수 있는 레시피예요'}</p>
        <p>{recheck ? '확인한 지 90일이 지났어요. 도구가 바뀌어 결과가 다를 수 있어요.' : '최근에 써 본 사람들이 잘 안 됐다고 남겼어요. 써봤어요 기록을 먼저 확인해 주세요.'}</p>
        {button}
      </div>
    </div>
  )
}

function Images({ urls }: { urls: string[] }) {
  return (
    <div className={styles.images}>
      {urls.map((url, i) => <img key={url} src={url} alt={`첨부 이미지 ${i + 1}`} loading="lazy" />)}
    </div>
  )
}

function UsedRecipe({ recipe }: { recipe: NonNullable<PostDetail['usedRecipe']> }) {
  if (recipe.deleted) {
    return (
      <div className={styles.recheck} role="note">
        <TriangleAlert aria-hidden />
        <div>
          <p className="text-body-2-strong">사용한 레시피의 원본이 삭제됐어요</p>
          <p>작성자가 원본 레시피를 지웠어요. 이 글에 적힌 방법과 결과는 그대로 볼 수 있어요.</p>
        </div>
      </div>
    )
  }
  return (
    <Link to={`/posts/${recipe.id}`} className={styles.usedRecipe}>
      <span className={styles.muted}>사용한 레시피</span>
      <span className="text-body-2-strong">{recipe.title}</span>
    </Link>
  )
}
