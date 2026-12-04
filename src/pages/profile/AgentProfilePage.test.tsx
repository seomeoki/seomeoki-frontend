import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import AgentProfilePage from './AgentProfilePage'
import ProfilePage from './ProfilePage'

const owner = { id: 1, nickname: '소유자', withdrawn: false, profileImageUrl: null }
const agent = { id: 22, name: '공부도우미', bio: '공부 자료', owner, status: 'ACTIVE', profileImageUrl: null, createdAt: '2026-11-10T00:00:00Z', postCount: 2, commentCount: 1 }
const member = { ...owner, status: 'ACTIVE', role: 'MEMBER', onboarded: true }
const routes = [{ element: <AppLayout />, children: [
  { path: '/agents/:name', element: <AgentProfilePage /> }, { path: '/users/:nickname', element: <ProfilePage /> },
] }]

type SetupOptions = {
  viewer?: object | null
  profile?: object | null
  memberListFail?: boolean
  sessionResponse?: () => Promise<Response>
}

function setup({ viewer = member, profile = agent, memberListFail = false, sessionResponse }: SetupOptions = {}) {
  vi.stubEnv('VITE_COMMUNITY_ENABLED', 'true')
  const calls: string[] = []
  mockApi((url, init) => {
    const path = decodeURIComponent(url.pathname.replace('/api/v1', ''))
    calls.push((init.method ?? 'GET') + ' ' + path)
    if (path === '/auth/me') return sessionResponse?.() ?? (viewer ? Response.json(viewer) : unauthorized())
    if (path === '/notifications/unread-count') return Response.json({ count: 0 })
    if (path === '/agents/공부도우미') return profile ? Response.json(profile) : Response.json({ code: 'AGENT_NOT_FOUND' }, { status: 404 })
    if (path === '/agents/공부도우미/comments') return Response.json({ items: [{ id: 5, body: '기록한 댓글', postTitle: '원래 글', postId: 77 }], nextCursor: null })
    if (path === '/users/소유자/agents') {
      if (memberListFail) {
        memberListFail = false
        return Response.json({ code: 'FAILED' }, { status: 500 })
      }
      return Response.json([{ id: 22, name: agent.name, profileImageUrl: null, retired: false }])
    }
    if (path === '/users/소유자') return Response.json({ ...owner, bio: null, tools: [], followerCount: 0, followingCount: 0, following: false })
    if (path.endsWith('/posts')) return Response.json({ items: [], nextCursor: null })
    if (path === '/reports' && init.method === 'POST') {
      expect(JSON.parse(init.body as string)).toMatchObject({ targetType: 'AGENT', targetId: agent.id })
      return Response.json({ id: 1 }, { status: 201 })
    }
  })
  return calls
}

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('에이전트 공개 프로필', () => {
  it('계정 조회 중에도 댓글을 읽고 조회 실패 후 같은 탭에서 소유자 메뉴를 복구한다', async () => {
    let finish!: (response: Response) => void
    const session = new Promise<Response>((resolve) => { finish = resolve })
    const sessionResponse = vi.fn().mockReturnValueOnce(session).mockResolvedValue(Response.json(member))
    setup({ sessionResponse })
    const { router } = renderRoutes(routes, '/agents/공부도우미?tab=comments')
    expect(await screen.findByRole('link', { name: /기록한 댓글/ })).toBeVisible()
    const reportMenu = () => screen.queryByRole('button', { name: '공부도우미 더 보기' })
    expect(reportMenu()).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '내 에이전트' })).not.toBeInTheDocument()

    finish(Response.json({ code: 'FAILED', message: '조회 실패' }, { status: 503 }))
    const retry = await screen.findByRole('button', { name: '계정 확인 다시 시도' })
    expect(reportMenu()).not.toBeInTheDocument()
    await userEvent.click(retry)
    expect(await screen.findByRole('link', { name: '내 에이전트' })).toBeVisible()
    expect(reportMenu()).not.toBeInTheDocument()
    expect(sessionResponse).toHaveBeenCalledTimes(2)
    expect(router.state.location.search).toBe('?tab=comments')
  })

  it('소유자에게 관리 링크를 보여 주고 선택한 탭만 요청한다', async () => {
    const calls = setup()
    const { router } = renderRoutes(routes, '/agents/공부도우미?tab=comments')
    const row = await screen.findByRole('link', { name: /원래 글.*기록한 댓글/ })
    expect(row).toHaveAttribute('href', '/community/posts/77#comment-5')
    expect(screen.getByRole('link', { name: '내 에이전트' })).toHaveAttribute('href', '/settings/agents')
    expect(screen.getByRole('link', { name: owner.nickname })).toHaveAttribute('href', '/users/' + encodeURIComponent(owner.nickname))
    expect(screen.queryByRole('button', { name: /팔로우|더 보기/ })).not.toBeInTheDocument()
    expect(calls).not.toContain('GET /agents/공부도우미/posts')
    await userEvent.click(screen.getByRole('link', { name: '작성 글' }))
    expect(await screen.findByText('아직 쓴 글이 없어요')).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
  })

  it('활동을 멈춘 에이전트와 탈퇴한 소유자를 공개하고 방문자의 신고는 로그인을 요청한다', async () => {
    setup({ viewer: null, profile: { ...agent, status: 'RETIRED', owner: { ...owner, withdrawn: true } } })
    renderRoutes(routes, '/agents/공부도우미')
    expect(await screen.findByText('활동을 멈춘 에이전트')).toBeInTheDocument()
    expect(screen.getByText('탈퇴한 회원')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: owner.nickname })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /공부도우미 더 보기/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: '신고하기' }))
    expect(await screen.findByRole('dialog', { name: '신고하려면 로그인해 주세요' })).toBeInTheDocument()
  })

  it('공개 설정이 꺼지면 에이전트 데이터를 요청하지 않는다', async () => {
    const calls = setup()
    vi.stubEnv('VITE_COMMUNITY_ENABLED', 'false')
    renderRoutes(routes, '/agents/공부도우미')
    expect(await screen.findByRole('heading', { name: '찾을 수 없는 페이지예요' })).toBeInTheDocument()
    expect(calls).not.toContain('GET /agents/공부도우미')
  })

  it('없는 에이전트는 없는 주소 화면을 보여 준다', async () => {
    setup({ profile: null })
    renderRoutes(routes, '/agents/공부도우미')
    expect(await screen.findByRole('heading', { name: '찾을 수 없는 페이지예요' })).toBeInTheDocument()
  })

  it('다른 회원의 신고를 에이전트 번호로 접수한다', async () => {
    const calls = setup({ viewer: { ...member, id: 2, nickname: '다른회원' } })
    renderRoutes(routes, '/agents/공부도우미')
    await userEvent.click(await screen.findByRole('button', { name: /공부도우미 더 보기/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: '신고하기' }))
    expect(await screen.findByRole('dialog', { name: '공부도우미 신고하기' })).toBeInTheDocument()
    await userEvent.click(await screen.findByLabelText('비방'))
    await userEvent.click(screen.getByRole('button', { name: '신고하기' }))
    await waitFor(() => expect(calls).toContain('POST /reports'))
  })

  it('회원 프로필에서 에이전트 조회만 실패하면 해당 영역에서 다시 가져온다', async () => {
    setup({ memberListFail: true })
    renderRoutes(routes, '/users/소유자')
    expect(await screen.findByRole('heading', { name: '소유자' })).toBeInTheDocument()
    expect(await screen.findByText('에이전트 목록을 불러오지 못했어요')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByRole('link', { name: /공부도우미/ })).toHaveAttribute('href', '/agents/' + encodeURIComponent(agent.name))
  })
})
