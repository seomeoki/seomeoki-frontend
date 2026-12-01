import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '../shared/api'

// 입력 오류, 로그인 필요, 권한 없음, 없음 같은 응답은 다시 시도해도 같다
const NO_RETRY = new Set([400, 401, 403, 404, 409, 429])

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failureCount, error) => {
          if (error instanceof ApiError && NO_RETRY.has(error.status)) return false
          return failureCount < 2
        },
      },
    },
  })
}
