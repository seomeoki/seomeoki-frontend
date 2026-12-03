import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import HomePage from './HomePage'

const member = { id: 1, nickname: '디자인하는하루', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true }
const author = { id: 2, nickname: '코드리뷰하는곰', profileImageUrl: null, withdrawn: false }
const post = (id: number, extra: object = {}) => ({
  id, type: 'STORY', title: `글 ${id}`, excerpt: '본문', topicId: 7, author, tags: [], thumbnailUrl: null,
  answered: false, likeCount: 3, commentCount: 1, saveCount: 0, createdAt: new Date().toISOString(), ...extra,
})
const routes = [{ element: <AppLayout />, children: [
  { path: '/', element: <HomePage /> },
  { path: '/posts/:id', element: <h1>글 상세</h1> },
  { path: '/users/:nickname', element: <h1>회원 프로필</h1> },
] }]

function setup({ me = member as object | null, pages = {} as Record<string, unknown>, sidebarQuestions = () => Response.json({ items: [], nextCursor: null }) } = {}) {
  const requests: string[] = []
  mockApi((url) => {
    const path = url.pathname.replace('/api/v1', '')
    if (path === '/auth/me') return me ? Response.json(me) : unauthorized()
    if (path === '/notifications/unread-count') return Response.json({ count: 0 })
    if (path === '/topics') return Response.json([{ id: 7, slug: 'development', name: '개발' }])
    if (path === '/users/recommended') return Response.json([{ user: { id: 3, nickname: '퀴즈만드는민서', profileImageUrl: null, withdrawn: false }, bio: '문제 만드는 법', following: false }])
    if (path === '/posts') {
      requests.push(url.search)
      if (url.searchParams.get('unanswered') === 'true') return sidebarQuestions()
      const key = `${url.searchParams.get('feed')}:${url.searchParams.get('cursor') ?? ''}`
      return Response.json(pages[key] ?? { items: [], nextCursor: null })
    }
  })
  return requests
}

afterEach(() => vi.unstubAllGlobals())

describe('홈', () => {
  it('넓은 화면에서 질문과 회원 링크를 키보드로 열 수 있다', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    const requests = setup({ sidebarQuestions: () => Response.json({ items: [post(7, { type: 'QUESTION', title: '답변 대기 질문' })], nextCursor: null }) })
    const { router } = renderRoutes(routes, '/')
    const sidebar = within(await screen.findByRole('complementary', { name: '홈 모아 보기' }))
    const question = await sidebar.findByRole('link', { name: '답변 대기 질문' })
    expect(requests).toContain('?feed=all&sort=latest&type=QUESTION&unanswered=true&size=3')
    question.focus()
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('heading', { name: '글 상세' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/posts/7')
    await act(() => router.navigate(-1))
    const people = within(await screen.findByRole('region', { name: '활발한 사람' }))
    const person = await people.findByRole('link', { name: '퀴즈만드는민서' })
    person.focus()
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('heading', { name: '회원 프로필' })).toBeInTheDocument()
    expect(decodeURIComponent(router.state.location.pathname)).toBe('/users/퀴즈만드는민서')
  })

  it('질문 목록을 다시 불러오는 동안에도 피드와 사람 목록을 표시한다', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    const sidebarQuestions = vi.fn()
      .mockImplementationOnce(() => Response.json({ code: 'INTERNAL_ERROR', message: '오류' }, { status: 500 }))
      .mockImplementation(() => Response.json({ items: [], nextCursor: null }))
    setup({ pages: { 'all:': { items: [post(1)], nextCursor: null } }, sidebarQuestions })
    renderRoutes(routes, '/')
    const questions = within(await screen.findByRole('region', { name: '답변을 기다리는 질문' }))
    expect(await questions.findByRole('alert')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: '글 1' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: '퀴즈만드는민서' })).toBeInTheDocument()
    await userEvent.click(questions.getByRole('button', { name: '다시 시도' }))
    expect(await questions.findByText('답변을 기다리는 질문이 없어요')).toBeInTheDocument()
  })

  it('서버가 고정한 글에 고정 표시를 붙이고 더 보기로 다음 글을 붙인다', async () => {
    setup({ pages: { 'all:': { items: [post(1, { pinned: true }), post(2)], nextCursor: '2' }, 'all:2': { items: [post(3)], nextCursor: null } } })
    renderRoutes(routes, '/')
    const card = (await screen.findByRole('link', { name: '글 1' })).closest('article')!
    expect(within(card).getByText('고정 글')).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: '글 2' }).closest('article')!).queryByText('고정 글')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '글 더 보기' }))
    expect(await screen.findByRole('link', { name: '글 3' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '글 더 보기' })).not.toBeInTheDocument()
  })

  it('정렬과 유형 필터를 주소에 남기고 그 값으로 조회한다', async () => {
    const requests = setup()
    const { router } = renderRoutes(routes, '/')
    await userEvent.click(await screen.findByRole('button', { name: '인기' }))
    await userEvent.click(screen.getByRole('button', { name: '질문' }))
    await waitFor(() => expect(router.state.location.search).toBe('?sort=popular&type=QUESTION'))
    await waitFor(() => expect(requests).toContain('?feed=all&sort=popular&type=QUESTION&size=20'))
    expect(screen.getByRole('button', { name: '질문' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('방문자가 팔로잉을 누르면 로그인 안내를 띄운다', async () => {
    setup({ me: null })
    const { router } = renderRoutes(routes, '/')
    await userEvent.click(await screen.findByRole('button', { name: '팔로잉' }))
    expect(await screen.findByRole('dialog', { name: '팔로잉 글을 보려면 로그인해 주세요' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
  })

  it('팔로우한 사람이 없으면 활동 중인 사람을 추천한다', async () => {
    const requests = setup()
    renderRoutes(routes, '/?feed=following')
    expect(await screen.findByText('아직 팔로우한 사람이 없어요')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: '퀴즈만드는민서 팔로우' })).toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: '홈 모아 보기' })).not.toBeInTheDocument()
    expect(requests.some((request) => request.includes('unanswered'))).toBe(false)
  })

  it('넓은 화면에서 팔로잉 피드가 비면 추천을 오른쪽에 한 번만 보여 준다', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    setup()
    renderRoutes(routes, '/?feed=following')
    await screen.findByText('아직 팔로우한 사람이 없어요')
    const sidebar = within(screen.getByRole('complementary', { name: '홈 모아 보기' }))
    expect(await sidebar.findByRole('link', { name: '퀴즈만드는민서' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: '퀴즈만드는민서 팔로우' })).toHaveLength(1)
  })

  it('다음 글을 불러오지 못하면 위의 글을 둔 채 다시 시도를 보여 준다', async () => {
    setup({ pages: { 'all:': { items: [post(2)], nextCursor: '2' } } })
    renderRoutes(routes, '/')
    await screen.findByRole('link', { name: '글 2' })
    const original = vi.mocked(fetch).getMockImplementation()!
    vi.mocked(fetch).mockImplementation(async (input, init) =>
      String(input).includes('cursor=2') ? Response.json({ code: 'INTERNAL_ERROR', message: '오류' }, { status: 500 }) : original(input as string, init),
    )
    await userEvent.click(screen.getByRole('button', { name: '글 더 보기' }))
    expect(await screen.findByText('다음 글을 불러오지 못했어요')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '글 2' })).toBeInTheDocument()
  })
})
