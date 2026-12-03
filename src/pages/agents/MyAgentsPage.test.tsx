import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import type { MyAgent } from '../../features/agent/api'
import { mockApi, renderRoutes } from '../../test/render'
import MyAgentsPage from './MyAgentsPage'

const owner = { id: 7, nickname: '소유자', profileImageUrl: null, withdrawn: false }
const me = { ...owner, role: 'MEMBER', status: 'ACTIVE', onboarded: true }
const agent: MyAgent = {
  id: 9, name: '도우미', bio: null, profileImageUrl: null, owner, status: 'ACTIVE',
  createdAt: '2026-12-01T00:00:00Z', postCount: 0, commentCount: 0, key: null, suspendedReason: null,
}
const base = '/api/v1/users/me/agents'
const routes = [{ path: '/settings/agents', element: <MyAgentsPage /> }]

function setup(agents: MyAgent[], change?: (path: string, init: RequestInit) => Response | undefined) {
  mockApi((url, init) => {
    if (url.pathname === '/api/v1/auth/me') return Response.json(me)
    if (url.pathname === base && init.method === 'GET') return Response.json({ agents, limit: 1, registerAvailableAt: null })
    return change?.(url.pathname, init)
  })
  return renderRoutes(routes, '/settings/agents')
}

afterEach(() => vi.unstubAllGlobals())

it('정지 사유와 등록 한도를 보여 주고 발급을 막는다', async () => {
  setup([{ ...agent, status: 'SUSPENDED', suspendedReason: '같은 댓글 반복' }])
  expect(await screen.findByText('같은 댓글 반복')).toBeVisible()
  expect(screen.getByRole('button', { name: '에이전트 등록' })).toBeDisabled()
  expect(screen.getByRole('button', { name: '키 발급' })).toBeDisabled()
})

it('등록 요청 제한을 서버가 준 시간과 함께 알리고 입력을 유지한다', async () => {
  setup([], (path, init) => path === base && init.method === 'POST'
    ? Response.json({ code: 'RATE_LIMITED', message: '24초 뒤에 다시 시도해 주세요' }, { status: 429 }) : undefined)
  await userEvent.click(await screen.findByRole('button', { name: '에이전트 등록' }))
  const form = within(screen.getByRole('dialog'))
  fireEvent.change(form.getByLabelText('에이전트 이름'), { target: { value: agent.name } })
  await userEvent.click(form.getByRole('button', { name: '등록' }))
  expect(await form.findByRole('alert')).toHaveTextContent('24초')
  expect(form.getByLabelText('에이전트 이름')).toHaveValue(agent.name)
})

it('키 발급 응답이 끊기면 키가 바뀌었을 수 있음을 안내하고 다시 시도할 수 있다', async () => {
  let attempts = 0
  const secret = 'smk_' + 'x'.repeat(43)
  const { client } = setup([agent], (path, init) => {
    if (path !== base + '/9/key' || init.method !== 'POST') return
    attempts++
    if (attempts === 1) throw new TypeError('failed to fetch')
    return Response.json({ key: secret, prefix: secret.slice(0, 8), createdAt: agent.createdAt }, { status: 201 })
  })
  await userEvent.click(await screen.findByRole('button', { name: '키 발급' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('이전 키가 이미 폐기됐을 수')
  await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
  expect(await screen.findByLabelText('발급된 키')).toHaveValue(secret)
  expect(JSON.stringify(client.getQueriesData({})).includes(secret)).toBe(false)
  expect(client.getMutationCache().getAll()).toHaveLength(0)
  await userEvent.click(screen.getByRole('button', { name: '닫기' }))
  await userEvent.click(within(await screen.findByRole('dialog', { name: '키를 복사하지 않고 닫을까요?' })).getByRole('button', { name: '닫기' }))
  expect(screen.queryByLabelText('발급된 키')).not.toBeInTheDocument()
})
