import type { ErrorBody, FieldError } from './types'

export const API_BASE = '/api/v1'

// Spring Security 쿠키 CSRF 저장소의 기본 이름
const CSRF_COOKIE = 'XSRF-TOKEN'
const CSRF_HEADER = 'X-XSRF-TOKEN'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fieldErrors: FieldError[]
  readonly retryAt: Date | null
  // 공통 형식 밖의 값. 위키 편집 충돌의 current 같은 것
  readonly body: Record<string, unknown>

  constructor(status: number, body: ErrorBody & Record<string, unknown>, retryAfter: string | null = null) {
    super(body.message)
    this.name = 'ApiError'
    this.status = status
    this.code = body.code
    this.fieldErrors = body.fieldErrors ?? []
    this.body = body
    this.retryAt = parseRetryAfter(retryAfter)
  }
}

function parseRetryAfter(header: string | null) {
  if (!header) return null
  const value = header.trim()
  let timestamp: number
  if (/^\d+$/.test(value)) timestamp = Date.now() + Number(value) * 1000
  else if (/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(value)) timestamp = Date.parse(value)
  else return null
  const date = new Date(timestamp)
  return Number.isFinite(date.getTime()) ? date : null
}

type Query = Record<string, string | number | boolean | null | undefined>

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  query?: Query
  body?: unknown
  signal?: AbortSignal
}

function readCookie(name: string) {
  const prefix = `${name}=`
  const found = document.cookie.split('; ').find((part) => part.startsWith(prefix))
  return found ? decodeURIComponent(found.slice(prefix.length)) : undefined
}

function buildUrl(path: string, query?: Query) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) params.set(key, String(value))
  }
  const search = params.toString()
  return `${API_BASE}${path}${search ? `?${search}` : ''}`
}

async function toApiError(response: Response) {
  const fallback: ErrorBody = { code: 'UNKNOWN', message: '요청을 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요' }
  const retryAfter = response.headers.get('Retry-After')
  try {
    const body = (await response.json()) as Partial<ErrorBody> & Record<string, unknown>
    return new ApiError(response.status, {
      ...body,
      code: body.code ?? fallback.code,
      message: body.message ?? fallback.message,
      fieldErrors: body.fieldErrors,
    }, retryAfter)
  } catch {
    return new ApiError(response.status, fallback, retryAfter)
  }
}

// 모든 API 호출이 지나는 함수. 쿠키를 보내고 상태를 바꾸는 요청에 CSRF 토큰을 붙인다
export async function api<T>(path: string, { method = 'GET', query, body, signal }: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (method !== 'GET') {
    const token = readCookie(CSRF_COOKIE)
    if (token) headers[CSRF_HEADER] = token
  }

  let response: Response
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'include',
      signal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(0, { code: 'NETWORK_ERROR', message: '인터넷 연결을 확인해 주세요' })
  }

  if (!response.ok) throw await toApiError(response)
  // 본문이 없는 성공 응답도 있다
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}
