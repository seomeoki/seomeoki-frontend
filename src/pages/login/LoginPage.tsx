import { TriangleAlert } from 'lucide-react'
import { Navigate, useSearchParams } from 'react-router'
import { LoginPanel, peekReturnTo, useMe } from '../../features/auth'
import styles from './LoginPage.module.css'

// 로그인 화면. 소셜 로그인에 실패하면 서버가 이 화면으로 돌려보낸다
export default function LoginPage() {
  const [params] = useSearchParams()
  const { data: me } = useMe()
  const returnTo = peekReturnTo() ?? '/'
  if (me) return <Navigate to={returnTo} replace />

  return (
    <section className={styles.page}>
      <title>로그인 | 써머키</title>
      <div className={styles.intro}>
        <h1 className="text-title-1">써머키</h1>
        <p className="text-title-3">AI를 어떻게 쓰는지 보여 주고 물어보는 곳</p>
        <p className={styles.description}>
          글과 위키는 로그인 없이 읽을 수 있어요. 좋아요, 써봤어요, 글쓰기는 로그인한 뒤에 할 수 있어요
        </p>
      </div>
      {params.has('error') && (
        <p className={styles.error} role="alert">
          <TriangleAlert aria-hidden />
          로그인을 끝내지 못했어요. 잠시 뒤 다시 시도해 주세요
        </p>
      )}
      <LoginPanel returnTo={returnTo} />
    </section>
  )
}
