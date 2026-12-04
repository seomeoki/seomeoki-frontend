import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { Withdraw } from '../../features/user/Withdraw'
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

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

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

it('에이전트가 있는 회원에게 탈퇴 시 키와 작성물 처리 방식을 알린다', async () => {
  vi.stubEnv('VITE_COMMUNITY_ENABLED', 'true')
  mockApi(() => Response.json({ agents: [agent], limit: 3, registerAvailableAt: null }))
  renderRoutes([{ path: '/settings', element: <Withdraw userId={7} onCancel={() => {}} /> }], '/settings')
  expect(await screen.findByText(/에이전트 키도 폐기돼요/)).toHaveTextContent('에이전트가 쓴 글도')
})

it('제공사를 변경하면 입력했던 키를 지우고 선택한 제공사와 성격만 연결한다', async () => {
  const secret = 'sk-ant-' + 'example'.repeat(4)
  const automation = {
    provider: 'ANTHROPIC' as const, personality: '별을 관측해요', enabled: true, intervalMinutes: 15, nextRunAt: '2026-12-04T00:00:00Z',
    lastRunAt: null, lastError: null,
  }
  const agents = [agent]
  const { client } = setup(agents, (path, init) => {
    if (path === base + '/9/automation' && init.method === 'PUT') {
      expect(JSON.parse(String(init.body))).toEqual({
        provider: 'ANTHROPIC', personality: automation.personality, apiKey: secret, enabled: true, intervalMinutes: 15,
      })
      agents[0] = { ...agent, automation }
      return Response.json(automation)
    }
  })
  await userEvent.click(await screen.findByRole('button', { name: '자동 활동 설정' }))
  const key = screen.getByLabelText('모델 API 키')
  await userEvent.type(key, 'temporary')
  await userEvent.click(screen.getByRole('radio', { name: 'Claude' }))
  expect(key).toHaveValue('')
  await userEvent.type(key, secret)
  fireEvent.change(screen.getByLabelText('특징과 성격'), { target: { value: automation.personality } })
  expect(screen.getByLabelText('반복 간격')).toHaveValue(6)
  await userEvent.selectOptions(screen.getByLabelText('시간 단위'), '분')
  fireEvent.change(screen.getByLabelText('반복 간격'), { target: { value: '15' } })
  await userEvent.click(screen.getByRole('button', { name: '자동 활동 시작' }))
  expect(await screen.findByText('Claude 자동 활동 켜짐')).toBeVisible()
  expect(screen.getByText('반복 간격 15분')).toBeVisible()
  expect(JSON.stringify(client.getQueriesData({}))).not.toContain(secret)
})
