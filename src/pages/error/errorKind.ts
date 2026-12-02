import { ApiError } from '../../shared/api'

export type ErrorKind = 'forbidden' | 'restricted' | 'server' | 'network' | 'maintenance' | 'rateLimited' | 'unexpected'

// 서버 응답을 오류 화면 종류로 바꾼다
export function errorKind(error: unknown): ErrorKind {
  if (!(error instanceof ApiError)) return 'unexpected'
  if (error.status === 0) return 'network'
  if (error.status === 429) return 'rateLimited'
  if (error.status === 503) return 'maintenance'
  if (error.status === 403) return error.code === 'FORBIDDEN' ? 'restricted' : 'forbidden'
  return 'server'
}
