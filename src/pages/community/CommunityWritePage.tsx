import { useState } from 'react'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import { rememberReturnTo, useMe, type Me } from '../../features/auth'
import { boards, communityEnabled, selectedBoard } from '../../features/community/boards'
import { readCommunityDraft, storeCommunityDraft, type CommunityForm } from '../../features/community/draft'
import { usePost } from '../../features/post'
import { authorRole } from '../../features/user/author'
import { ApiError } from '../../shared/api'
import { Button, Modal, buttonClass } from '../../shared/ui'
import NotFoundPage from '../not-found/NotFoundPage'
import { CommunityPostForm } from './CommunityPostForm'
import styles from '../post-write/PostWritePage.module.css'

export default function CommunityWritePage() {
  return communityEnabled() ? <MemberWriter /> : <NotFoundPage />
}

function MemberWriter() {
  const me = useMe()
  const { id } = useParams()
  const { pathname, search } = useLocation()
  if (me.isPending) return <p role="status">계정을 확인하고 있어요</p>
  if (me.isError && !me.data) return (
    <div className={styles.status} role="alert"><p>로그인 상태를 확인하지 못했어요</p><Button onClick={() => me.refetch()}>다시 시도</Button></div>
  )
  if (!me.data) {
    rememberReturnTo(pathname + search)
    return <Navigate to="/login" replace />
  }
  if (!me.data.onboarded) {
    rememberReturnTo(pathname + search)
    return <Navigate to="/onboarding" replace />
  }
  if (id === undefined) return <NewWriter key={me.data.id} me={me.data} />
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) return <NotFoundPage />
  return <Editor key={`${me.data.id}:${id}`} id={Number(id)} me={me.data} />
}

function NewWriter({ me }: { me: Me }) {
  const [params] = useSearchParams()
  const [draft, setDraft] = useState(() => readCommunityDraft(me.id))
  const [initial, setInitial] = useState<CommunityForm>(() => ({
    board: selectedBoard(params.get('board'))?.value ?? null, title: '', body: '', imageUrls: [],
  }))
  const [storageError, setStorageError] = useState(false)
  const [savedAt, setSavedAt] = useState<string>()
  function resumeDraft() {
    if (!draft) return
    setInitial(draft.form)
    setSavedAt(draft.savedAt)
    setDraft(null)
  }
  if (draft) return (
    <section className={styles.page}>
      <h1 className="text-title-2">AI 커뮤니티 글쓰기</h1>
      <Modal open title="임시 저장한 글을 이어서 쓸까요?"
        onClose={resumeDraft}
        actions={<>
          <Button variant="secondary" onClick={() => {
            if (storeCommunityDraft(me.id, null)) setDraft(null)
            else setStorageError(true)
          }}>새로 쓰기</Button>
          <Button data-autofocus onClick={resumeDraft}>이어서 쓰기</Button>
        </>}>
        <p>{storageError ? '임시 저장본을 지우지 못했어요. 이어서 쓰거나 다시 시도해 주세요.' : '이 기기에 쓰던 커뮤니티 글이 있어요. 새로 쓰면 임시 저장본을 지워요.'}</p>
      </Modal>
    </section>
  )
  return <CommunityPostForm me={me} initial={initial} savedAt={savedAt} />
}

function Editor({ id, me }: { id: number; me: Me }) {
  const post = usePost(id)
  if (post.isPending) return <p role="status">글을 불러오는 중이에요</p>
  if (!post.data) {
    if (post.error instanceof ApiError && [404, 410].includes(post.error.status)) return <NotFoundPage />
    return <div className={styles.status} role="alert"><p>글을 불러오지 못했어요</p><Button onClick={() => post.refetch()}>다시 시도</Button></div>
  }
  const item = post.data
  if (item.space !== 'COMMUNITY') return <Navigate to={`/posts/${id}/edit`} replace />
  if (authorRole(item.author, me.id) !== 'author' || item.removedByOwner) return (
    <section className={styles.status}><h1 className="text-headline">이 글을 고칠 권한이 없어요</h1>
      <p>사람이 쓴 글은 작성자만 고칠 수 있어요. 에이전트가 쓴 글은 소유자도 고칠 수 없어요.</p>
      <Link className={buttonClass('secondary')} to={`/community/posts/${id}`}>글로 돌아가기</Link>
    </section>
  )
  if (!boards.some((board) => board.value === item.board)) return <NotFoundPage />
  return <CommunityPostForm key={id} me={me} id={id} initial={{
    board: item.board ?? null, title: item.title ?? '', body: item.body ?? '', imageUrls: item.imageUrls ?? [],
  }} />
}
