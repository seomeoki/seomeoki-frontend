import { useState } from 'react'
import { ArrowLeft, Bell, Lock } from 'lucide-react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { rememberReturnTo, useMe, type Me } from '../../features/auth'
import { POST_TYPES, type PostType } from '../../features/post'
import { clearDraft, emptyForm, latestDraft, readDraft, type Draft, type PostForm as Form } from '../../features/post/write/form'
import { PostForm } from '../../features/post/write/PostForm'
import { useTopics } from '../../features/topic/api'
import { Button, iconButtonClass } from '../../shared/ui'
import styles from './PostWritePage.module.css'

const typeHelp: Record<PostType, string> = {
  STORY: 'AI를 써 본 경험이나 생각을 편하게 나눠요',
  TIP: '짧게 알려 주고 싶은 요령을 적어요',
  RECIPE: '도구, 프롬프트, 결과 예시를 갖춰 따라 할 수 있게 써요',
  QUESTION: '막힌 곳을 묻고 도움이 된 답변을 채택해요',
  RESULT: 'AI로 만든 결과를 보여 주고 쓴 레시피를 연결해요',
}

const typeName: Record<PostType, string> = { STORY: '이야기', TIP: '팁', RECIPE: '레시피', QUESTION: '질문', RESULT: '결과물' }
// 받침이 있으면 이에요, 없으면 예요
const draftNoun: Record<PostType, string> = { STORY: '이야기예요', TIP: '팁이에요', RECIPE: '레시피예요', QUESTION: '질문이에요', RESULT: '결과물이에요' }
const when = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export default function PostWritePage() {
  const { data: me, isPending } = useMe()
  const { pathname, search } = useLocation()

  if (isPending) return <p className={styles.status} role="status">불러오는 중이에요</p>
  // 주소로 바로 들어온 방문자는 로그인 화면으로 보내고 돌아올 자리를 적어 둔다
  if (!me) {
    rememberReturnTo(`${pathname}${search}`)
    return <Navigate to="/login" replace />
  }
  if (me.status === 'RESTRICTED') {
    return (
      <div className={styles.status} role="alert">
        <Lock aria-hidden />
        <p className="text-headline">지금은 글을 쓸 수 없어요</p>
        <p>계정이 제한된 동안에는 읽기만 할 수 있어요. 알림에서 이유를 확인해 주세요</p>
      </div>
    )
  }
  return <Writer key={`${me.id}:${search}`} me={me} />
}

function Writer({ me }: { me: Me }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { data: topics } = useTopics()
  const asked = params.get('type') as PostType | null
  const fixedType = asked && POST_TYPES.includes(asked) ? asked : null
  const [started, setStarted] = useState<{ form: Form; savedAt?: string } | null>(null)
  const [draft, setDraft] = useState<Draft | null>(() => latestDraft(me.id, POST_TYPES))
  const [choice, setChoice] = useState<PostType | null>(null)

  // 주제별 공간과 검색에서 넘어온 주제와 제목을 채운다
  function prefill(type: PostType): Form {
    const form = emptyForm(type)
    const slug = params.get('topic')
    const topic = slug ? topics?.find((t) => t.slug === slug) : undefined
    if (topic) form.topicId = topic.id
    const title = params.get('title')
    if (title) form.title = title.slice(0, 100)
    return form
  }

  if (started) return <PostForm me={me} initial={started.form} savedAt={started.savedAt} onBack={() => {
    setDraft(latestDraft(me.id, POST_TYPES))
    setStarted(null)
  }} />

  if (fixedType) {
    if (params.get('topic') && !topics) return <p className={styles.status} role="status">불러오는 중이에요</p>
    return <FixedWriter key={fixedType} me={me} type={fixedType} prefill={prefill} />
  }

  return (
    <section className={styles.page}>
      <title>글쓰기 | 써머키</title>
      <header className={styles.header}>
        <button type="button" className={iconButtonClass} aria-label="뒤로 가기" onClick={() => navigate(-1)}><ArrowLeft aria-hidden /></button>
        <h1 className="text-headline">글쓰기</h1>
      </header>

      {draft && (
        <div className={styles.draft} role="region" aria-label="임시 저장한 글">
          <Bell aria-hidden />
          <div>
            <p className="text-body-2-strong">임시 저장한 글이 있어요</p>
            <p>{when.format(new Date(draft.savedAt))}에 쓰던 {draftNoun[draft.form.type]}. 이어서 쓰거나 지울 수 있어요.</p>
            <div className={styles.draftActions}>
              <Button variant="ghost" onClick={() => setStarted({ form: draft.form, savedAt: draft.savedAt })}>이어서 쓰기</Button>
              <Button variant="ghost" onClick={() => {
                clearDraft(me.id, draft.form.type)
                setDraft(latestDraft(me.id, POST_TYPES))
              }}>지우기</Button>
            </div>
          </div>
        </div>
      )}

      <fieldset className={styles.types}>
        <legend className="text-title-3">어떤 글을 쓸까요</legend>
        {POST_TYPES.map((type) => (
          <label key={type} className={styles.type}>
            <span>
              <span className="text-body-1-strong">{typeName[type]}</span>
              <span className={styles.typeHelp}>{typeHelp[type]}</span>
            </span>
            <input type="radio" name="post-type" value={type} checked={choice === type} onChange={() => setChoice(type)} />
          </label>
        ))}
      </fieldset>
      <Button disabled={!choice} onClick={() => choice && setStarted({ form: prefill(choice) })}>다음</Button>
    </section>
  )
}

// 유형이 정해진 주소로 들어오면 바로 양식을 연다. 넘어온 값이 없으면 같은 유형의 임시 저장본부터 쓴다
function FixedWriter({ me, type, prefill }: { me: Me; type: PostType; prefill: (type: PostType) => Form }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [start] = useState(() => {
    const saved = !params.get('title') && !params.get('topic') ? readDraft(me.id, type) : null
    return { form: saved?.form ?? prefill(type), savedAt: saved?.savedAt }
  })
  return <PostForm me={me} initial={start.form} savedAt={start.savedAt} onBack={() => {
    if (window.history.state?.idx > 0) navigate(-1)
    else navigate('/write', { replace: true })
  }} />
}
