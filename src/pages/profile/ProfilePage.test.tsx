import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import FollowsPage from '../follows/FollowsPage'
import ProfilePage from './ProfilePage'

const me = { id: 1, nickname: '디자인하는하루', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true }
const profile = (nickname: string, extra: object = {}) => ({
  id: nickname.length, nickname, bio: '소개', profileImageUrl: null, topics: [], tools: [{ id: 2, slug: 'claude', name: 'Claude' }],
  createdAt: '2026-11-01T00:00:00Z', followerCount: 1204, followingCount: 87, following: false, ...extra,
})
const routes = [{
  element: <AppLayout />,
  children: [
    { path: '/users/:nickname', element: <ProfilePage /> },
    { path: '/users/:nickname/followers', element: <FollowsPage /> },
    { path: '/users/:nickname/following', element: <FollowsPage /> },
  ],
}]

function setup({ viewer = me as object | null, following = false } = {}) {
  const calls: string[] = []
  mockApi((url, init) => {
    const path = decodeURIComponent(url.pathname.replace('/api/v1', ''))
    if (init.method && init.method !== 'GET') calls.push(`${init.method} ${path}`)
    if (path === '/auth/me') return viewer ? Response.json(viewer) : unauthorized()
    if (path === '/notifications/unread-count') return Response.json({ count: 0 })
    if (path === '/users/없는사람') return Response.json({ code: 'USER_NOT_FOUND', message: '없음' }, { status: 404 })
    if (path.endsWith('/follow')) return new Response(null, { status: 204 })
    if (path === '/reports') return Response.json({ id: 1 }, { status: 201 })
    if (/\/(posts|tried|followers|following|saves)$/.test(path)) return Response.json({ items: [], nextCursor: null })
    const match = path.match(/^\/users\/([^/]+)$/)
    if (match) return Response.json(profile(match[1], { following }))
  })
  return calls
}

afterEach(() => vi.unstubAllGlobals())

describe('프로필', () => {
  it('내 프로필에는 프로필 편집과 저장한 글 탭이 있다', async () => {
    setup()
    renderRoutes(routes, '/users/디자인하는하루')
    expect(await screen.findByRole('heading', { name: '디자인하는하루' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '프로필 편집' })).toHaveAttribute('href', '/settings')
    expect(screen.getByRole('link', { name: '저장한 글' })).toBeInTheDocument()
    expect(await screen.findByText('아직 쓴 글이 없어요')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '첫 글 쓰기' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '팔로워 1,204명' })).toHaveAttribute('href', '/users/%EB%94%94%EC%9E%90%EC%9D%B8%ED%95%98%EB%8A%94%ED%95%98%EB%A3%A8/followers')
  })

  it('남의 프로필에는 저장한 글 탭이 없고 주소로 들어와도 작성 글을 보여 준다', async () => {
    setup()
    renderRoutes(routes, '/users/코드리뷰하는곰?tab=saved')
    expect(await screen.findByRole('button', { name: '코드리뷰하는곰 팔로우' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '저장한 글' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '작성 글' })).toHaveAttribute('aria-current', 'page')
  })

  it('언팔로우는 확인을 받고 취소하면 그대로 둔다', async () => {
    const calls = setup({ following: true })
    renderRoutes(routes, '/users/코드리뷰하는곰')
    await userEvent.click(await screen.findByRole('button', { name: '코드리뷰하는곰 팔로잉' }))
    expect(screen.getByRole('dialog', { name: '팔로우를 끊을까요?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(calls).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: '코드리뷰하는곰 팔로잉' }))
    await userEvent.click(screen.getByRole('button', { name: '팔로우 끊기' }))
    await waitFor(() => expect(calls).toEqual(['DELETE /users/코드리뷰하는곰/follow']))
    expect(screen.getByRole('button', { name: '코드리뷰하는곰 팔로우' })).toBeInTheDocument()
  })

  it('방문자가 팔로우를 누르면 로그인 안내를 띄운다', async () => {
    const calls = setup({ viewer: null })
    renderRoutes(routes, '/users/코드리뷰하는곰')
    await userEvent.click(await screen.findByRole('button', { name: '코드리뷰하는곰 팔로우' }))
    expect(await screen.findByRole('dialog', { name: '코드리뷰하는곰님을 팔로우하려면 로그인해 주세요' })).toBeInTheDocument()
    expect(calls).toEqual([])
  })

  it('남의 프로필의 더 보기에서 회원을 신고한다', async () => {
    const calls = setup()
    renderRoutes(routes, '/users/코드리뷰하는곰')
    await userEvent.click(await screen.findByRole('button', { name: '코드리뷰하는곰님 더 보기' }))
    await userEvent.click(screen.getByRole('menuitem', { name: '신고하기' }))
    await userEvent.click(await screen.findByLabelText('비방'))
    await userEvent.click(screen.getByRole('button', { name: '신고하기' }))
    await waitFor(() => expect(calls).toContain('POST /reports'))
  })

  it('다른 회원에게 돌아가면 작성 중이던 신고를 닫고 새 창의 입력을 비운다', async () => {
    const calls = setup()
    const { router } = renderRoutes(routes, '/users/첫회원')
    await screen.findByRole('heading', { name: '첫회원' })
    await router.navigate('/users/두번째회원')
    await userEvent.click(await screen.findByRole('button', { name: '두번째회원님 더 보기' }))
    await userEvent.click(screen.getByRole('menuitem', { name: '신고하기' }))
    await userEvent.click(await screen.findByLabelText('기타'))
    await userEvent.type(screen.getByRole('textbox', { name: '설명' }), '두 번째 회원에 대한 설명')
    await router.navigate(-1)
    await screen.findByRole('heading', { name: '첫회원' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '첫회원님 더 보기' }))
    await userEvent.click(screen.getByRole('menuitem', { name: '신고하기' }))
    expect(await screen.findByLabelText('기타')).not.toBeChecked()
    expect(screen.getByRole('textbox', { name: '설명 (선택)' })).toHaveValue('')
    expect(calls).not.toContain('POST /reports')
  })

  it('없는 사람은 찾을 수 없음 화면을 보여 준다', async () => {
    setup()
    renderRoutes(routes, '/users/없는사람')
    expect(await screen.findByRole('heading', { name: '찾을 수 없는 페이지예요' })).toBeInTheDocument()
  })
})

describe('팔로워와 팔로잉 목록', () => {
  it('주소에 맞는 탭을 고르고 비어 있으면 안내한다', async () => {
    setup()
    renderRoutes(routes, '/users/디자인하는하루/following')
    expect(await screen.findByRole('link', { name: '팔로잉 87' })).toHaveAttribute('aria-current', 'page')
    expect(await screen.findByText('아직 팔로우한 사람이 없어요')).toBeInTheDocument()
  })
})
