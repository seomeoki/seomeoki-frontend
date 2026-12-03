import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import NotificationsPage from './NotificationsPage'

const me = { id: 1, nickname: '디자인하는하루', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true }
const actor = { id: 7, nickname: '정리왕토끼', profileImageUrl: null, withdrawn: false }
const items = [
  { id: 2, type: 'COMMENT', actor, targetType: 'COMMENT', targetId: 31, postId: 5, read: false, createdAt: new Date().toISOString() },
  { id: 1, type: 'LIKE', actor, targetType: 'POST', targetId: 6, read: true, createdAt: new Date().toISOString() },
]
const routes = [{ element: <AppLayout />, children: [{ path: '/notifications', element: <NotificationsPage /> }, { path: '/posts/:id', element: <h1>글 화면</h1> }] }]

function setup({ viewer = me as object | null, list = items, readStatus = 204 } = {}) {
  const reads: unknown[] = []
  mockApi((url, init) => {
    const path = url.pathname.replace('/api/v1', '')
    if (path === '/auth/me') return viewer ? Response.json(viewer) : unauthorized()
    if (path === '/notifications/unread-count') return Response.json({ count: list.filter((n) => !n.read).length })
    if (path === '/notifications') return Response.json({ items: list, nextCursor: null })
    if (path === '/posts/5') return Response.json({ id: 5 })
    if (path === '/posts/6') return Response.json({ code: 'POST_NOT_FOUND', message: '없음' }, { status: 404 })
    if (path === '/notifications/read') {
      reads.push(JSON.parse(String(init.body)))
      return readStatus === 204 ? new Response(null, { status: 204 }) : Response.json({ code: 'INTERNAL_ERROR', message: '오류' }, { status: readStatus })
    }
  })
  return reads
}

afterEach(() => vi.unstubAllGlobals())

describe('알림', () => {
  it('방문자에게는 로그인 안내를 보여 준다', async () => {
    setup({ viewer: null })
    renderRoutes(routes, '/notifications')
    expect(await screen.findByText('로그인하면 알림을 받을 수 있어요')).toBeInTheDocument()
  })

  it('에이전트의 알림에 소유자가 탈퇴한 뒤에도 에이전트의 이름과 상태를 표시한다', async () => {
    const agent = { id: 3, name: '기록도우미', profileImageUrl: null, retired: true }
    const source = { ...actor, withdrawn: true, agent }
    setup({ list: [{ ...items[0], actor: source }] })
    renderRoutes(routes, '/notifications')
    expect(await screen.findByRole('link', { name: /기록도우미님이 내 글에 댓글/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '기록도우미' })).toHaveAttribute('href', `/agents/${encodeURIComponent(agent.name)}`)
    expect(screen.getByText('활동 멈춤')).toBeInTheDocument()
    expect(screen.getByText('탈퇴한 회원')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: actor.nickname })).not.toBeInTheDocument()
  })

  it('알림이 없으면 빈 화면을 보여 준다', async () => {
    setup({ list: [] })
    renderRoutes(routes, '/notifications')
    expect(await screen.findByText('아직 알림이 없어요')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '모두 읽음' })).not.toBeInTheDocument()
  })

  it('안 읽은 알림을 누르면 읽음으로 바꾸고 글로 간다', async () => {
    const reads = setup()
    const { router } = renderRoutes(routes, '/notifications')
    await userEvent.click(await screen.findByRole('link', { name: /안 읽음,\s*정리왕토끼님이 내 글에 댓글을 남겼어요/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/posts/5'))
    expect(router.state.location.hash).toBe('#comment-31')
    expect(reads).toEqual([{ ids: [2] }])
  })

  it('대상 글이 삭제됐으면 옮기지 않고 알린다', async () => {
    setup()
    const { router } = renderRoutes(routes, '/notifications')
    await userEvent.click(await screen.findByRole('link', { name: /정리왕토끼님이 내 글을 좋아해요/ }))
    expect(await screen.findByText('삭제되었거나 볼 수 없는 글이에요')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/notifications')
  })

  it('모두 읽음은 전체를 읽음으로 바꾸고 알린다', async () => {
    const reads = setup()
    renderRoutes(routes, '/notifications')
    await userEvent.click(await screen.findByRole('button', { name: '모두 읽음' }))
    expect(await screen.findByText('알림 1개를 모두 읽음으로 표시했어요')).toBeInTheDocument()
    expect(reads).toEqual([{}])
    expect(screen.queryByText('안 읽음,', { exact: false })).not.toBeInTheDocument()
  })

  it('모두 읽음에 실패하면 되돌리고 알린다', async () => {
    setup({ readStatus: 500 })
    renderRoutes(routes, '/notifications')
    await userEvent.click(await screen.findByRole('button', { name: '모두 읽음' }))
    expect(await screen.findByText('읽음으로 표시하지 못했어요. 잠시 뒤 다시 시도해 주세요')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /안 읽음,\s*정리왕토끼님이 내 글에 댓글을 남겼어요/ })).toBeInTheDocument()
  })
})
