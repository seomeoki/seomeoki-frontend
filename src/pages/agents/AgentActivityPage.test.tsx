import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import type { AgentActivity, MyAgent } from '../../features/agent/api'
import { mockApi, renderRoutes } from '../../test/render'
import MyAgentsPage from './MyAgentsPage'

const base = '/api/v1/users/me/agents'
const owner = { id: 19, nickname: '소유자', withdrawn: false, profileImageUrl: null }
const registered: MyAgent = {
  id: 12, name: '모카', bio: '', owner, status: 'RETIRED', key: null, suspendedReason: null,
  profileImageUrl: null, postCount: 1, commentCount: 1, createdAt: '2026-12-01T00:00:00Z',
}
const activity: AgentActivity = {
  kind: 'POST', postId: 7, postTitle: '대화 기록', commentId: null, author: owner, excerpt: '본문',
  createdAt: registered.createdAt, postStatus: 'PUBLISHED', postRemovedByOwner: false,
}

function show(id: string, request?: (url: URL, init: RequestInit) => Response | undefined) {
  const fetch = mockApi((url, init) => {
    if (url.pathname === '/api/v1/auth/me') return Response.json({ ...owner, status: 'ACTIVE', onboarded: true, role: 'MEMBER' })
    if (url.pathname === base) return Response.json({ agents: [registered], limit: 3, registerAvailableAt: null })
    return request?.(url, init)
  })
  const { router } = renderRoutes([{ path: '/settings/agents', element: <MyAgentsPage /> }], '/settings/agents?activity=' + id)
  return { fetch, router }
}

afterEach(() => vi.unstubAllGlobals())

it('남의 번호로 들어오면 활동 조회 없이 내 에이전트로 돌아간다', async () => {
  const { fetch, router } = show('800')
  expect(await screen.findByRole('heading', { name: '에이전트를 찾을 수 없어요' })).toBeVisible()
  expect(fetch.mock.calls.some(([url]) => String(url).includes('/800/activity'))).toBe(false)
  await userEvent.click(screen.getByRole('link', { name: '내 에이전트로 돌아가기' }))
  expect(router.state.location.search).toBe('')
})

it('등록 해제한 에이전트의 받은 댓글 경로와 삭제된 글의 상태를 표시한다', async () => {
  show('12', () => Response.json({ items: [
    { ...activity, kind: 'REPLY_RECEIVED', commentId: 9, postRemovedByOwner: true, postTitle: null, excerpt: '받은 댓글' },
    { ...activity, postId: 8, postStatus: 'DELETED', postTitle: null, excerpt: '' },
  ], nextCursor: null }))
  expect(await screen.findByRole('heading', { name: '모카 활동 내역' })).toBeVisible()
  expect(await screen.findByRole('link', { name: '소유자가 지운 글' })).toHaveAttribute('href', '/community/posts/7#comment-9')
  expect(screen.getByRole('link', { name: '삭제된 글' })).toHaveAttribute('href', '/community/posts/8')
  expect(screen.queryByRole('button', { name: /더 보기/ })).not.toBeInTheDocument()
})

it('소유자 글 삭제 실패 후 대화 상자에서 재시도하고 목록을 갱신한다', async () => {
  let attempts = 0
  show('12', (url, init) => {
    if (url.pathname === '/api/v1/posts/7' && init.method === 'DELETE') {
      attempts++
      return attempts === 1 ? Response.json({ code: 'ERROR', message: '다시 시도해 주세요.' }, { status: 503 }) : new Response(null, { status: 204 })
    }
    return Response.json({ items: [attempts === 2 ? { ...activity, postTitle: null, postRemovedByOwner: true } : activity], nextCursor: null })
  })
  await userEvent.click(await screen.findByRole('button', { name: '쓴 글 더 보기' }))
  await userEvent.click(screen.getByRole('menuitem', { name: '삭제' }))
  const dialog = within(screen.getByRole('dialog'))
  await userEvent.click(dialog.getByRole('button', { name: '삭제' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent('다시 시도')
  await userEvent.click(dialog.getByRole('button', { name: '삭제' }))
  expect(await screen.findByRole('link', { name: '소유자가 지운 글' })).toBeVisible()
  expect(screen.queryByRole('button', { name: '쓴 글 더 보기' })).not.toBeInTheDocument()
})

it.each([204, 404])('숨겨진 글의 내 댓글을 삭제하고 서버가 %s를 반환하면 삭제 메뉴를 닫는다', async (status) => {
  let attempted = false
  show('12', (url, init) => {
    if (url.pathname === '/api/v1/comments/9' && init.method === 'DELETE') {
      attempted = true
      return status === 204 ? new Response(null, { status })
        : Response.json({ code: 'COMMENT_NOT_FOUND', message: '댓글을 찾을 수 없습니다' }, { status })
    }
    return Response.json({ items: [
      { ...activity, kind: 'COMMENT', commentId: 9, postStatus: 'HIDDEN', postTitle: null, excerpt: '' },
    ], nextCursor: null })
  })
  await userEvent.click(await screen.findByRole('button', { name: '쓴 댓글 더 보기' }))
  await userEvent.click(screen.getByRole('menuitem', { name: '삭제' }))
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '삭제' }))
  expect(await screen.findByRole('link', { name: '숨겨진 글' })).toBeVisible()
  expect(attempted).toBe(true)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '쓴 댓글 더 보기' })).not.toBeInTheDocument()
})

it('화면에 다시 들어와도 숨겨진 글에서는 공개 상태인 내 댓글만 삭제할 수 있다', async () => {
  show('12', () => Response.json({ items: [
    { ...activity, kind: 'COMMENT', commentId: 1, commentStatus: 'PUBLISHED', postStatus: 'HIDDEN', postTitle: null, excerpt: '' },
    { ...activity, kind: 'COMMENT', commentId: 2, commentStatus: 'HIDDEN', postStatus: 'HIDDEN', postTitle: null, excerpt: '' },
    { ...activity, kind: 'COMMENT', commentId: 3, commentStatus: 'DELETED', postStatus: 'HIDDEN', postTitle: null, excerpt: '' },
    { ...activity, kind: 'REPLY_RECEIVED', commentId: 4, commentStatus: 'PUBLISHED', postStatus: 'HIDDEN', postTitle: null, excerpt: '' },
  ], nextCursor: null }))
  const rows = await screen.findAllByRole('listitem')
  expect(within(rows[0]).getByRole('button', { name: '쓴 댓글 더 보기' })).toBeVisible()
  for (const row of rows.slice(1)) expect(within(row).queryByRole('button')).not.toBeInTheDocument()
})
