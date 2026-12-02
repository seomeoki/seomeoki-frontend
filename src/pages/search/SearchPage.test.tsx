import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import SearchPage from './SearchPage'

const author = { id: 2, nickname: '정리왕토끼', profileImageUrl: null, withdrawn: false }
const post = (id: number) => ({
  id, type: 'TIP', title: `회의록 글 ${id}`, excerpt: '본문', topicId: 8, author, tags: [], thumbnailUrl: null,
  answered: false, likeCount: 0, commentCount: 0, saveCount: 0, createdAt: new Date().toISOString(),
})
const wikiItem = { id: 5, slug: 'meeting-notes', title: '회의록 정리', kind: 'GUIDE', excerpt: '요약 방법', updatedAt: new Date().toISOString() }
const routes = [{ path: '/search', element: <SearchPage /> }, { path: '*', element: <p>다른 화면</p> }]

function setup(respond: (params: URLSearchParams) => object | Response) {
  const requests: URLSearchParams[] = []
  mockApi((url) => {
    const path = url.pathname.replace('/api/v1', '')
    if (path === '/auth/me') return unauthorized()
    if (path === '/topics') return Response.json([{ id: 8, slug: 'automation', name: '업무 자동화' }])
    if (path === '/tools') return Response.json([{ id: 1, slug: 'claude', name: 'Claude' }, { id: 6, slug: 'gemini', name: 'Gemini' }])
    if (path === '/search') {
      requests.push(url.searchParams)
      const body = respond(url.searchParams)
      return body instanceof Response ? body : Response.json(body)
    }
  })
  return requests
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('검색', () => {
  it('검색어를 주소에 담고 글과 위키를 함께 보여 주며 더 보기는 글 쪽만 넘긴다', async () => {
    const requests = setup((p) =>
      p.get('cursor')
        ? { query: '회의록', posts: { items: [post(1)], nextCursor: null }, wiki: null }
        : { query: '회의록', posts: { items: [post(2)], nextCursor: '2' }, wiki: { items: [wikiItem], nextCursor: null } },
    )
    const { router } = renderRoutes(routes, '/search')
    await userEvent.type(screen.getByRole('searchbox', { name: '검색어' }), '  회의록 {Enter}')
    await waitFor(() => expect(router.state.location.search).toBe('?q=%ED%9A%8C%EC%9D%98%EB%A1%9D'))
    expect(await screen.findByRole('link', { name: '회의록 글 2' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /회의록 정리/ })).toHaveAttribute('href', '/wiki/meeting-notes')
    expect(requests[0].get('scope')).toBe('ALL')
    await userEvent.click(screen.getByRole('button', { name: '검색 결과 더 보기' }))
    expect(await screen.findByRole('link', { name: '회의록 글 1' })).toBeInTheDocument()
    expect(requests[1].get('scope')).toBe('POSTS')
    expect(requests[1].get('cursor')).toBe('2')
  })

  it('유형 구분과 도구 필터를 주소와 요청에 담는다', async () => {
    const requests = setup(() => ({ query: '회의록', posts: { items: [post(1)], nextCursor: null }, wiki: null }))
    const { router } = renderRoutes(routes, '/search?q=회의록')
    await screen.findByRole('link', { name: '회의록 글 1' })
    await userEvent.click(screen.getByRole('button', { name: '팁' }))
    await userEvent.click(screen.getByRole('button', { name: '도구' }))
    const dialog = await screen.findByRole('dialog', { name: '도구로 거르기' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Gemini' }))
    await userEvent.click(within(dialog).getByRole('button', { name: '적용' }))
    await waitFor(() => expect(new URLSearchParams(router.state.location.search).get('tool')).toBe('gemini'))
    const last = requests.at(-1)!
    expect(last.get('type')).toBe('TIP')
    expect(last.get('tool')).toBe('gemini')
    expect(last.get('scope')).toBe('POSTS')
    expect(screen.getByRole('button', { name: /도구 Gemini/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('결과가 없으면 검색어를 제목에 채운 질문 글쓰기를 권한다', async () => {
    setup(() => ({ query: '녹취록 화자 구분', posts: { items: [], nextCursor: null }, wiki: { items: [], nextCursor: null } }))
    renderRoutes(routes, '/search?q=녹취록 화자 구분')
    expect(await screen.findByText('찾는 글이 아직 없어요')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '이 내용으로 질문하기' })).toHaveAttribute('href', `/write?type=QUESTION&title=${encodeURIComponent('녹취록 화자 구분')}`)
  })

  it('실패하면 다시 시도할 수 있고 최근 검색어를 다시 고를 수 있다', async () => {
    let fail = true
    setup(() => (fail ? Response.json({ code: 'INTERNAL_ERROR', message: '잠시 뒤 다시 시도해 주세요' }, { status: 500 }) : { query: '엑셀', posts: { items: [post(3)], nextCursor: null }, wiki: null }))
    const { router } = renderRoutes(routes, '/search?q=엑셀')
    expect(await screen.findByText('검색 결과를 불러오지 못했어요')).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByRole('link', { name: '회의록 글 3' })).toBeInTheDocument()
    await router.navigate('/search')
    await userEvent.click(await screen.findByRole('button', { name: '엑셀' }))
    await waitFor(() => expect(new URLSearchParams(router.state.location.search).get('q')).toBe('엑셀'))
  })
})
