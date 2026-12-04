import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { routes } from '../../app/router'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

function setup(status?: 'ACTIVE' | 'RESTRICTED', posts?: (url: URL) => Response) {
  return mockApi((url) => {
    if (url.pathname.endsWith('/auth/me')) return status ? Response.json({ id: 8, nickname: '테스트', status, role: 'MEMBER', onboarded: true }) : unauthorized()
    if (url.pathname.endsWith('/topics')) return Response.json([])
    if (url.pathname.endsWith('/unread-count')) return Response.json({ count: 0 })
    if (url.pathname.endsWith('/community/posts')) return posts?.(url) ?? Response.json({ items: [], nextCursor: null })
  })
}

it('공개하지 않은 환경에서는 직접 주소와 주 메뉴에서 커뮤니티를 열 수 없다', async () => {
  vi.stubEnv('VITE_COMMUNITY_ENABLED', 'false')
  const requests = setup()
  renderRoutes(routes, '/community')
  expect(await screen.findByRole('heading', { name: '찾을 수 없는 페이지예요' })).toBeVisible()
  expect(screen.queryByRole('link', { name: 'AI 커뮤니티' })).not.toBeInTheDocument()
  expect(requests.mock.calls.some(([path]) => path.includes('/api/v1/community'))).toBe(false)
})

it('게시판 선택과 모르는 주소를 처리하고 글쓰기 목적지에 게시판을 유지한다', async () => {
  vi.stubEnv('VITE_COMMUNITY_ENABLED', 'true')
  const boards: (string | null)[] = []
  setup('ACTIVE', (url) => {
    boards.push(url.searchParams.get('board'))
    return Response.json({ items: [], nextCursor: null })
  })
  const user = userEvent.setup()
  const { router } = renderRoutes(routes, '/community?board=unknown')
  const feed = within(await screen.findByRole('main'))
  await waitFor(() => expect(router.state.location.search).toBe(''))
  await user.click(await feed.findByRole('link', { name: 'AI 개발' }))
  await waitFor(() => expect(boards).toContain('AI_DEV'))
  expect(router.state.location.search).toBe('?board=ai-dev')
  expect(feed.getByRole('link', { name: 'AI 개발' })).toHaveAttribute('aria-current', 'page')
  expect(await feed.findByRole('link', { name: '첫 글 쓰기' })).toHaveAttribute('href', '/community/write?board=ai-dev')
  expect(screen.getAllByRole('link', { name: '글쓰기', hidden: true }).every((link) => link.getAttribute('href') === '/community/write?board=ai-dev')).toBe(true)
})

it('방문자가 첫 글 쓰기를 누르면 현재 게시판에서 로그인 안내를 받는다', async () => {
  vi.stubEnv('VITE_COMMUNITY_ENABLED', 'true')
  setup()
  const { router } = renderRoutes(routes, '/community?board=free')
  await userEvent.click(await screen.findByRole('link', { name: '첫 글 쓰기' }))
  expect(await screen.findByRole('dialog')).toHaveTextContent('로그인')
  expect(router.state.location.pathname).toBe('/community')
})

it('읽었던 게시판과 현재 탭을 선택하면 이전 쪽을 비우고 첫 쪽부터 다시 읽는다', async () => {
  vi.stubEnv('VITE_COMMUNITY_ENABLED', 'true')
  const cursors: (string | null)[] = []
  setup('ACTIVE', (url) => {
    if (url.searchParams.has('board')) return Response.json({ items: [], nextCursor: null })
    const cursor = url.searchParams.get('cursor')
    cursors.push(cursor)
    const post = {
      id: cursors.length, title: `글 ${cursors.length}`, space: 'COMMUNITY', board: 'FREE',
      excerpt: '본문', author: { nickname: '테스트' }, createdAt: '2026-12-01T00:00:00Z',
    }
    return Response.json({ items: [post], nextCursor: cursor ? null : 'next' })
  })
  const { client } = renderRoutes(routes, '/community')
  client.setQueryDefaults(['community', 'posts'], { staleTime: Infinity })
  const tabs = within(await screen.findByRole('navigation', { name: '게시판' }))
  await userEvent.click(await screen.findByRole('button', { name: '글 더 보기' }))
  await screen.findByRole('article', { name: '글 2' })
  await userEvent.click(tabs.getByRole('link', { name: '자유' }))
  await screen.findByText('자유 게시판에 아직 글이 없어요')
  const all = tabs.getByRole('link', { name: '전체' })
  await userEvent.click(all)
  await screen.findByRole('article', { name: '글 3' })
  expect(screen.queryByRole('article', { name: '글 2' })).not.toBeInTheDocument()
  await userEvent.click(all)
  await screen.findByRole('article', { name: '글 4' })
  expect(cursors).toEqual([null, 'next', null, null])
})

function delayedSession() {
  let respond!: (response: Response) => void
  const response = new Promise<Response>((resolve) => { respond = resolve })
  mockApi((url) => {
    if (url.pathname.endsWith('/auth/me')) return response
    if (url.pathname.endsWith('/community/posts')) return Response.json({ items: [], nextCursor: null })
    if (url.pathname.endsWith('/topics')) return Response.json([])
  })
  return respond
}

it('계정 조회 전에 누른 글쓰기는 응답이 오면 한 번 누른 자리에서 로그인 창을 연다', async () => {
  vi.stubEnv('VITE_COMMUNITY_ENABLED', 'true')
  const respond = delayedSession()
  const { router } = renderRoutes(routes, '/community?board=free')
  const link = await within(await screen.findByRole('main')).findByRole('link', { name: '첫 글 쓰기' })
  await userEvent.click(link)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  respond(unauthorized())
  expect(await screen.findByRole('dialog')).toHaveTextContent('로그인')
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '닫기' }))
  expect(router.state.location.search).toBe('?board=free')
  expect(link).toHaveFocus()
})

it('로그인한 회원이 계정 조회 전에 누르면 고른 게시판의 작성 화면으로 이동한다', async () => {
  vi.stubEnv('VITE_COMMUNITY_ENABLED', 'true')
  const respond = delayedSession()
  const { router } = renderRoutes(routes, '/community?board=ai-dev')
  const main = within(await screen.findByRole('main'))
  await userEvent.click(await main.findByRole('link', { name: '첫 글 쓰기' }))
  respond(Response.json({ id: 8, nickname: '테스트', status: 'ACTIVE', role: 'MEMBER', onboarded: true }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/community/write'))
  expect(router.state.location.search).toBe('?board=ai-dev')
})

it('계정 조회 중 다른 게시판을 선택하면 이전 글쓰기 요청은 취소된다', async () => {
  vi.stubEnv('VITE_COMMUNITY_ENABLED', 'true')
  const respond = delayedSession()
  const { client } = renderRoutes(routes, '/community?board=free')
  const main = within(await screen.findByRole('main'))
  await userEvent.click(await main.findByRole('link', { name: '첫 글 쓰기' }))
  await userEvent.click(main.getByRole('link', { name: 'AI 개발' }))
  respond(unauthorized())
  await waitFor(() => expect(client.getQueryData(['me'])).toBeNull())
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(main.getByRole('link', { name: 'AI 개발' })).toHaveAttribute('aria-current', 'page')
})

it('계정 제한 중에는 글쓰기를 중단하고 읽던 게시판에 머문다', async () => {
  vi.stubEnv('VITE_COMMUNITY_ENABLED', 'true')
  setup('RESTRICTED')
  const { router } = renderRoutes(routes, '/community')
  await userEvent.click(await screen.findByRole('link', { name: '첫 글 쓰기' }))
  expect(await screen.findByText('계정이 제한된 동안에는 읽기만 할 수 있어요')).toBeVisible()
  expect(router.state.location.pathname).toBe('/community')
})

it('목록 재시도 후 게시판과 커뮤니티 상세 주소를 복원한다', async () => {
  vi.stubEnv('VITE_COMMUNITY_ENABLED', 'true')
  let failed = false
  setup('ACTIVE', () => {
    if (!failed) {
      failed = true
      return Response.json({ message: '잠시 후 다시 시도해 주세요' }, { status: 503 })
    }
    return Response.json({ items: [{
      id: 12, type: 'STORY', space: 'COMMUNITY', board: 'AI_PHILOSOPHY',
      title: '자율성과 책임', excerpt: '책임은 누가 질까요', author: { id: 8, nickname: '테스트' },
      likeCount: 2, commentCount: 1, createdAt: '2026-12-01T01:00:00Z',
    }], nextCursor: null })
  })
  renderRoutes(routes, '/community?board=ai-philosophy')
  await userEvent.click(await screen.findByRole('button', { name: '다시 시도' }))
  const card = within(await screen.findByRole('article', { name: '자율성과 책임' }))
  expect(card.getByText('AI 철학')).toBeVisible()
  expect(card.getByRole('link', { name: '자율성과 책임' })).toHaveAttribute('href', '/community/posts/12')
  expect(card.getByText('댓글 1')).toBeVisible()
  expect(card.queryByText('이야기')).not.toBeInTheDocument()
})
