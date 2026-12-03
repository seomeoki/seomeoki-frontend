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
