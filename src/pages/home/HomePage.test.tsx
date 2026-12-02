import { screen, waitFor, within } from '@testing-library/react'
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
const routes = [{ element: <AppLayout />, children: [{ path: '/', element: <HomePage /> }] }]

function setup({ me = member as object | null, pages = {} as Record<string, unknown> } = {}) {
  const requests: string[] = []
  mockApi((url) => {
    const path = url.pathname.replace('/api/v1', '')
    if (path === '/auth/me') return me ? Response.json(me) : unauthorized()
    if (path === '/notifications/unread-count') return Response.json({ count: 0 })
    if (path === '/topics') return Response.json([{ id: 7, slug: 'development', name: '개발' }])
    if (path === '/users/recommended') return Response.json([{ id: 3, nickname: '퀴즈만드는민서', bio: '문제 만드는 법', profileImageUrl: null, following: false }])
    if (path === '/posts') {
      requests.push(url.search)
      if (url.searchParams.get('pinned')) return Response.json({ items: [post(1, { pinned: true })], nextCursor: null })
      const key = `${url.searchParams.get('feed')}:${url.searchParams.get('cursor') ?? ''}`
      return Response.json(pages[key] ?? { items: [], nextCursor: null })
    }
  })
  return requests
}

afterEach(() => vi.unstubAllGlobals())

describe('홈', () => {
  it('고정 글을 위에 두고 목록에서는 빼며 더 보기로 다음 글을 붙인다', async () => {
    setup({ pages: { 'all:': { items: [post(1), post(2)], nextCursor: '2' }, 'all:2': { items: [post(3)], nextCursor: null } } })
    renderRoutes(routes, '/')
    const pinned = await screen.findByRole('list', { name: '운영자 고정 글' })
    expect(within(pinned).getByText('고정 글')).toBeInTheDocument()
    await screen.findByRole('link', { name: '글 2' })
    expect(screen.getAllByRole('link', { name: '글 1' })).toHaveLength(1)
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
    setup()
    renderRoutes(routes, '/?feed=following')
    expect(await screen.findByText('아직 팔로우한 사람이 없어요')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: '퀴즈만드는민서 팔로우' })).toBeInTheDocument()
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
