import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from './client'

function mockFetch(response: Response | Error) {
  const fn = vi.fn(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response)))
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
})

describe('api', () => {
  it('GET은 쿼리를 붙이고 쿠키를 보내며 CSRF 헤더를 넣지 않는다', async () => {
    document.cookie = 'XSRF-TOKEN=abc'
    const fetch = mockFetch(Response.json({ items: [], nextCursor: null }))
    const data = await api('/posts', { query: { sort: 'latest', cursor: undefined, type: null } })
    expect(data).toEqual({ items: [], nextCursor: null })
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/posts?sort=latest')
    expect(init.credentials).toBe('include')
    expect(init.headers).not.toHaveProperty('X-XSRF-TOKEN')
  })

  it('상태를 바꾸는 요청에는 쿠키의 CSRF 토큰을 헤더로 보낸다', async () => {
    document.cookie = 'XSRF-TOKEN=token%2Fvalue'
    const fetch = mockFetch(new Response(null, { status: 204 }))
    await expect(api('/posts/1/like', { method: 'PUT' })).resolves.toBeUndefined()
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(init.headers).toMatchObject({ 'X-XSRF-TOKEN': 'token/value' })
  })

  it('오류 응답을 code, message, fieldErrors로 바꾼다', async () => {
    mockFetch(Response.json({ code: 'INVALID_INPUT', message: '입력을 확인해 주세요', fieldErrors: [{ field: 'title', message: '제목을 적어 주세요' }] }, { status: 400 }))
    const error = await api('/posts', { method: 'POST', body: {} }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 400, code: 'INVALID_INPUT', message: '입력을 확인해 주세요', fieldErrors: [{ field: 'title', message: '제목을 적어 주세요' }] })
  })

  it('본문이 JSON이 아닌 오류와 연결 실패도 같은 형식으로 바꾼다', async () => {
    mockFetch(new Response('Bad Gateway', { status: 502 }))
    await expect(api('/posts')).rejects.toMatchObject({ status: 502, code: 'UNKNOWN', fieldErrors: [] })
    mockFetch(new TypeError('Failed to fetch'))
    await expect(api('/posts')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
  })

  it('Retry-After의 대기 초와 HTTP 날짜를 읽고 없는 값과 잘못된 값은 무시한다', async () => {
    const timestamp = Date.UTC(2026, 0, 2, 3, 4, 5)
    const now = vi.spyOn(Date, 'now').mockReturnValue(timestamp)
    try {
      for (const [value, expected] of [
        ['60', new Date(timestamp + 60_000)],
        [new Date(timestamp).toUTCString(), new Date(timestamp)],
        ['', null], ['-1', null], ['invalid', null],
      ] as const) {
        mockFetch(new Response(null, { status: 429, headers: value ? { 'Retry-After': value } : {} }))
        await expect(api('/files/presign')).rejects.toMatchObject({ retryAt: expected })
      }
    } finally {
      now.mockRestore()
    }
  })
})
