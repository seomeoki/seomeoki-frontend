import { useState } from 'react'
import { Lock } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { rememberReturnTo, useMe, type Me } from '../../features/auth'
import { communityEnabled } from '../../features/community/boards'
import { usePost, type PostDetail } from '../../features/post'
import { authorRole } from '../../features/user/author'
import { fromPost } from '../../features/post/write/form'
import { PostForm } from '../../features/post/write/PostForm'
import { ApiError } from '../../shared/api'
import { Button, buttonClass } from '../../shared/ui'
import NotFoundPage from '../not-found/NotFoundPage'
import styles from '../post-write/PostWritePage.module.css'

// 작성자만 들어와 글쓰기와 같은 양식으로 고친다. 유형은 바꿀 수 없다
export default function PostEditPage() {
  const { id = '' } = useParams()
  const postId = Number(id)
  const { data: me, isPending } = useMe()
  const post = usePost(postId)
  const { pathname } = useLocation()

  if (!Number.isInteger(postId) || postId <= 0) return <NotFoundPage />
  if (isPending || post.isPending) return <p className={styles.status} role="status">글을 불러오는 중이에요</p>
  if (!me) {
    rememberReturnTo(pathname)
    return <Navigate to="/login" replace />
  }
  if (post.isError) {
    if (post.error instanceof ApiError && [404, 410].includes(post.error.status)) return <NotFoundPage />
    return (
      <div className={styles.status} role="alert">
        <p className="text-headline">글을 불러오지 못했어요</p>
        <Button variant="secondary" onClick={() => post.refetch()}>다시 시도</Button>
      </div>
    )
  }
  if (post.data.space === 'COMMUNITY') {
    return communityEnabled() ? <Navigate to={`/community/posts/${postId}/edit`} replace /> : <NotFoundPage />
  }
  if (authorRole(post.data.author, me.id) !== 'author') {
    return (
      <section className={styles.status}>
        <title>권한 없음 | 써머키</title>
        <Lock aria-hidden />
        <h1 className="text-headline">글을 쓴 사람만 고칠 수 있어요</h1>
        <Link to={`/posts/${postId}`} className={buttonClass('secondary')}>글로 돌아가기</Link>
      </section>
    )
  }
  return <Editor key={post.data.id} me={me} post={post.data} />
}

function Editor({ me, post }: { me: Me; post: PostDetail }) {
  const navigate = useNavigate()
  const [initial] = useState(() => fromPost(post))
  return <PostForm me={me} initial={initial} postId={post.id} onBack={() => navigate(`/posts/${post.id}`)} />
}
