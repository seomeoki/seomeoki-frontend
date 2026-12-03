import { isRouteErrorResponse, useRouteError } from 'react-router'
import NotFoundPage from '../pages/not-found/NotFoundPage'
import { ErrorScreen } from '../pages/error/ErrorScreen'
import { errorKind } from '../pages/error/errorKind'

// 화면을 그리다 생긴 예상하지 못한 오류를 받는다
export function RouteError() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />
  if (import.meta.env.DEV) console.error(error)
  return <ErrorScreen kind={errorKind(error)} />
}
