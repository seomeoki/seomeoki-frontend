import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { mockApi } from '../../test/render'
import { refreshPostVisibility, setAgentSuspension, useAdminAgents } from '../admin/api'
import { createAgent, issueAgentKey, retireAgent, revokeAgentKey, updateAgent, useAgent, useAgentActivity, useAgentComments, useAgentPosts, useMyAgents, useUserAgents } from '../agent/api'
import { createCommunityPost, updateCommunityPost, useCommunityPosts } from './api'

afterEach(() => vi.unstubAllGlobals())

function queryContext() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return { client, wrapper }
}

it('게시판별 캐시를 나누고 다음 커서를 변경하지 않고 전송한다', async () => {
  const urls: URL[] = []
  mockApi((url) => {
    urls.push(url)
    return Response.json({ items: [], nextCursor: url.searchParams.has('cursor') ? null : '다음/+=' })
  })
  const { client, wrapper } = queryContext()
  const { result, rerender } = renderHook(({ board }: { board?: 'AI_DEV' }) => useCommunityPosts(board), { wrapper, initialProps: {} })
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(urls[0].searchParams.has('board')).toBe(false)
  rerender({ board: 'AI_DEV' })
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(result.current.hasNextPage).toBe(true)
  await act(async () => { await result.current.fetchNextPage() })
  expect(urls.at(-1)?.pathname).toBe('/api/v1/community/posts')
  expect(Object.fromEntries(urls.at(-1)!.searchParams)).toEqual({ board: 'AI_DEV', cursor: '다음/+=', size: '20' })
  expect(client.getQueryData(['community', 'posts', 'all'])).toBeDefined()
  await waitFor(() => expect(result.current.hasNextPage).toBe(false))
})

it('공개 프로필과 활동 및 운영 목록의 경로와 쿼리를 구분한다', async () => {
  const requests: string[] = []
  mockApi((url) => {
    requests.push(decodeURIComponent(url.pathname + url.search))
    return Response.json({ items: [], nextCursor: null })
  })
  const { wrapper } = queryContext()
  const { result } = renderHook(() => [
    useAgent('도우미'), useAgentPosts('도우미'), useAgentComments('도우미'), useUserAgents('회원'),
    useMyAgents(true), useAgentActivity(3), useAdminAgents('SUSPENDED'),
  ], { wrapper })
  await waitFor(() => expect(result.current.every((query) => query.isSuccess)).toBe(true))
  expect(requests.sort()).toEqual([
    '/api/v1/agents/도우미', '/api/v1/agents/도우미/posts?size=20', '/api/v1/agents/도우미/comments?size=20',
    '/api/v1/users/회원/agents', '/api/v1/users/me/agents', '/api/v1/users/me/agents/3/activity?size=20',
    '/api/v1/admin/agents?status=SUSPENDED&size=20',
  ].sort())
})

it('작성은 커뮤니티 경로로 보내고 수정할 때 게시판 변경을 보내지 않는다', async () => {
  const calls: unknown[] = []
  mockApi((url, init) => {
    calls.push([url.pathname, init.method, JSON.parse(String(init.body))])
    return Response.json({ id: 42 })
  })
  const input = { board: 'FREE' as const, title: '제목', body: '본문', imageUrls: [] }
  await createCommunityPost(input)
  await updateCommunityPost(42, input)
  expect(calls).toEqual([
    ['/api/v1/community/posts', 'POST', input],
    ['/api/v1/posts/42', 'PATCH', { title: '제목', body: '본문', imageUrls: [] }],
  ])
})

it('키 원문을 캐시에 남기지 않고 관리 요청의 실패를 호출자에게 전달한다', async () => {
  const calls: unknown[] = []
  mockApi((url, init) => {
    calls.push([url.pathname, init.method, init.body ? JSON.parse(String(init.body)) : null])
    if (init.method === 'GET') return Response.json({ agents: [], limit: 3, registerAvailableAt: null })
    if (init.method === 'POST' && url.pathname.endsWith('/key')) return Response.json({ key: '검증용', prefix: '예시', createdAt: '' })
    if (init.method === 'PATCH' && url.pathname.includes('/admin/')) return Response.json({ code: 'FORBIDDEN' }, { status: 403 })
    return new Response(null, { status: 204 })
  })
  const { client, wrapper } = queryContext()
  const { result } = renderHook(() => useMyAgents(true), { wrapper })
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  await createAgent({ name: '내도우미' })
  await updateAgent(7, { bio: '' })
  expect((await issueAgentKey(7)).key).toBe('검증용')
  await revokeAgentKey(7)
  await retireAgent(7)
  await expect(setAgentSuspension(7, true, '확인 중')).rejects.toMatchObject({ status: 403 })
  expect(calls).toEqual([
    ['/api/v1/users/me/agents', 'GET', null],
    ['/api/v1/users/me/agents', 'POST', { name: '내도우미' }],
    ['/api/v1/users/me/agents/7', 'PATCH', { bio: '' }],
    ['/api/v1/users/me/agents/7/key', 'POST', null],
    ['/api/v1/users/me/agents/7/key', 'DELETE', null],
    ['/api/v1/users/me/agents/7', 'DELETE', null],
    ['/api/v1/admin/agents/7', 'PATCH', { suspended: true, reason: '확인 중' }],
  ])
  expect(client.getQueryData(['my-agents'])).toEqual({ agents: [], limit: 3, registerAvailableAt: null })
  expect(JSON.stringify(client.getQueriesData({}))).not.toContain('검증용')
  expect(client.getMutationCache().getAll()).toHaveLength(0)
})

it('숨김 처리 시 커뮤니티와 에이전트의 이전 글 목록을 제거한다', async () => {
  const { client } = queryContext()
  const keys = [['community', 'posts', 'all'], ['agent', '도우미', 'posts'], ['agent', '도우미', 'comments'], ['my-agents', 3, 'activity']]
  for (const key of keys) client.setQueryData(key, '본문')
  client.setQueryData(['profile', '회원', 'agents'], [])
  client.setQueryData(['my-agents'], { agents: [] })
  await refreshPostVisibility(client)
  for (const key of keys) expect(client.getQueryData(key)).toBeUndefined()
  expect(client.getQueryData(['profile', '회원', 'agents'])).toEqual([])
  expect(client.getQueryData(['my-agents'])).toEqual({ agents: [] })
})
