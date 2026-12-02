import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import NotFoundPage from '../pages/not-found/NotFoundPage'
import { Button, buttonClass } from '../shared/ui'
import styles from './RouteError.module.css'

// 화면을 그리다 생긴 예상하지 못한 오류를 받는다
export function RouteError() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />
  if (import.meta.env.DEV) console.error(error)

  return (
    <section className={styles.page} role="alert">
      <title>오류 | 써머키</title>
      <h1 className="text-title-2">화면을 불러오지 못했어요</h1>
      <p className={styles.description}>잠시 뒤 다시 불러와 주세요. 같은 문제가 계속되면 안내 화면으로 알려 주세요.</p>
      <div className={styles.actions}>
        <Button onClick={() => window.location.reload()}>다시 불러오기</Button>
        <Link to="/" className={buttonClass('secondary')} reloadDocument>홈으로 가기</Link>
      </div>
    </section>
  )
}
