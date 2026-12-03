import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import WikiHomePage from './WikiHomePage'

const routes = [{ element: <AppLayout />, children: [
  { path: '/wiki', element: <WikiHomePage /> },
  { path: '/wiki/new', element: <h1>새 문서 작성</h1> },
] }]

const member = { id: 10, nickname: '회원', role: 'MEMBER', status: 'ACTIVE', onboarded: true }
const empty = () => Response.json({ items: [], nextCursor: null })

afterEach(() => vi.unstubAllGlobals())

it('조회 중에는 작성 단추가 대기하고 회원 확인 후 작성 화면을 연다', async () => {
  let finish!: (response: Response) => void
  const pending = new Promise<Response>((resolve) => { finish = resolve })
  mockApi((url) => url.pathname.endsWith('/auth/me') ? pending : empty())
  renderRoutes(routes, '/wiki')
  const button = screen.getByRole('button', { name: '새 문서 쓰기' })
  expect(button).toBeDisabled()
  expect(screen.getByText('로그인 상태를 확인하고 있어요')).toHaveAttribute('role', 'status')
  await userEvent.click(button)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  finish(Response.json(member))
  await screen.findAllByRole('link', { name: '내 프로필' })
  expect(screen.getByText('새 문서 쓰기를 사용할 수 있어요')).toBeInTheDocument()
  await userEvent.click(button)
  expect(await screen.findByRole('heading', { name: '새 문서 작성' })).toBeInTheDocument()
})

it('조회 실패 뒤 다시 확인하고 방문자이면 로그인 안내를 연다', async () => {
  let available = false
  mockApi((url) => url.pathname.endsWith('/auth/me') ? (available ? unauthorized() : new Response(null, { status: 503 })) : empty())
  renderRoutes(routes, '/wiki')
  const retry = await screen.findByRole('button', { name: '다시 확인' })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  retry.focus()
  await userEvent.keyboard('{Enter}')
  await screen.findByText('로그인 상태를 확인하지 못했어요')
  expect(retry).toHaveFocus()
  available = true
  await userEvent.keyboard('{Enter}')
  expect(await screen.findByRole('button', { name: '새 문서 쓰기' })).toHaveFocus()
  await userEvent.keyboard('{Enter}')
  expect(await screen.findByRole('dialog', { name: '위키 문서를 쓰려면 로그인해 주세요' })).toBeInTheDocument()
})
