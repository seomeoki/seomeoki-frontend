import { LoaderCircle, Lock } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { LoginRequired, useMe } from '../../features/auth'
import { useWikiDoc, wikiPath } from '../../features/wiki/api'
import { WikiForm } from '../../features/wiki/WikiForm'
import styles from '../../features/wiki/Wiki.module.css'
import { ApiError } from '../../shared/api'
import { buttonClass } from '../../shared/ui'
import NotFoundPage from '../not-found/NotFoundPage'
import { ErrorScreen } from '../error/ErrorScreen'
import { errorKind } from '../error/errorKind'

export default function WikiEditPage() {
  const { slug = '' } = useParams()
  const { data: me, isPending: mePending } = useMe()
  const doc = useWikiDoc(slug)

  if (mePending || doc.isPending) return <p className={styles.muted} role="status"><LoaderCircle aria-hidden size={16} /> 문서를 불러오는 중이에요</p>
  if (!me?.nickname) return <LoginRequired title="로그인한 뒤에 위키를 고칠 수 있어요" description="회원이면 누구나 위키를 고칠 수 있어요" />
  if (doc.isError) {
    if (doc.error instanceof ApiError && doc.error.status === 404) return <NotFoundPage />
    return <ErrorScreen kind={errorKind(doc.error)} onRetry={() => doc.refetch()} />
  }
  const blocked = me.status === 'RESTRICTED'
    ? { title: '지금은 고칠 수 없어요', text: '계정이 제한되어 지금은 읽기만 할 수 있어요. 제한 사유는 알림에서 볼 수 있어요.' }
    : doc.data.locked && me.role !== 'ADMIN'
      ? { title: '운영자가 잠근 문서예요', text: '잠긴 문서는 운영자만 고칠 수 있어요. 고칠 내용은 문서의 댓글로 남겨 주세요.' }
      : null
  if (blocked) {
    return (
      <section className={styles.state}>
        <title>{`${blocked.title} | 써머키`}</title>
        <Lock aria-hidden />
        <h1 className="text-headline">{blocked.title}</h1>
        <p className={styles.muted}>{blocked.text}</p>
        {me.status === 'RESTRICTED' && <Link to="/notifications" className={buttonClass('secondary')}>알림 보기</Link>}
        <Link to={wikiPath(slug)} className={buttonClass('secondary')}>문서로 돌아가기</Link>
      </section>
    )
  }
  return <WikiForm key={`${me.id}:${doc.data.slug}`} me={me} doc={doc.data} initial={{ title: doc.data.title, kind: doc.data.kind, body: doc.data.body, summary: '' }} />
}
