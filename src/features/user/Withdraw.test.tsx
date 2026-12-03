import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import SettingsPage from '../../pages/settings/SettingsPage'
import WithdrawnPage from '../../pages/withdrawn/WithdrawnPage'

const me = { id: 1, nickname: '하루', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true }
const profile = { ...me, topics: [], tools: [], createdAt: '', followerCount: 0, followingCount: 0, following: false }
const routes = [{ element: <AppLayout />, children: [
  { path: '/settings', element: <SettingsPage /> },
  { path: '/', element: <h1>홈 화면</h1> },
  { path: '/withdrawn', element: <WithdrawnPage /> },
] }]

function setup(result: () => Response | Promise<Response> = () => new Response(null, { status: 204 }), sessionEndsOnFailure = false) {
  let viewer: object | null = me
  const sent: unknown[] = []
  mockApi(async (url, init) => {
    const path = decodeURIComponent(url.pathname.replace('/api/v1', ''))
    if (path === '/auth/me') return viewer ? Response.json(viewer) : unauthorized()
    if (path === '/users/하루') return Response.json(profile)
    if (path === '/users/me' && init.method === 'DELETE') {
      sent.push(JSON.parse(String(init.body)))
      const res = await result()
      if (res.ok || sessionEndsOnFailure) viewer = null
      return res
    }
  })
  return sent
}

afterEach(() => vi.unstubAllGlobals())

describe('탈퇴', () => {
  it('탈퇴 처리 중에는 취소와 Esc로 창을 닫거나 다른 화면으로 나갈 수 없다', async () => {
    let finish!: (response: Response) => void
    const result = new Promise<Response>((resolve) => { finish = resolve })
    const sent = setup(() => result)
    const { router } = renderRoutes(routes, '/settings?step=withdraw')
    await userEvent.click(await screen.findByLabelText('익명으로 남기기'))
    await userEvent.click(screen.getByLabelText('위키 기여는 익명으로 남는다는 것을 확인했어요'))
    await userEvent.click(screen.getByRole('button', { name: '탈퇴 계속하기' }))
    await userEvent.click(await screen.findByRole('button', { name: '탈퇴하기' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('button', { name: '취소' })).toBeDisabled()
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(screen.getByRole('button', { name: '탈퇴 처리 중' })).toBeDisabled()
    await router.navigate('/')
    expect(router.state.location.pathname).toBe('/settings')
    finish(new Response(null, { status: 204 }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/withdrawn'))
    expect(await screen.findByText(/쓴 글은 익명으로 남았어요/)).toBeInTheDocument()
  })

  it('설정에서 들어가 글 처리와 위키 안내 확인을 받고 한 번 더 물은 뒤 탈퇴 완료 화면으로 간다', async () => {
    const sent = setup()
    const { router } = renderRoutes(routes, '/settings')
    await userEvent.click(await screen.findByRole('link', { name: '탈퇴하기' }))
    expect(await screen.findByRole('heading', { name: '탈퇴하기 전에 확인해 주세요' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '탈퇴 계속하기' }))
    expect(screen.getByText('내가 쓴 글을 어떻게 할지 골라 주세요')).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('내 글 삭제하기'))
    await userEvent.click(screen.getByRole('button', { name: '탈퇴 계속하기' }))
    expect(screen.getByText('위키 기여가 익명으로 남는다는 것을 확인해 주세요')).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('위키 기여는 익명으로 남는다는 것을 확인했어요'))
    await userEvent.click(screen.getByRole('button', { name: '탈퇴 계속하기' }))
    expect(await screen.findByText(/작성한 글은 삭제되고/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '탈퇴하기' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/withdrawn'))
    expect(await screen.findByRole('heading', { name: '탈퇴가 끝났어요' })).toBeInTheDocument()
    expect(screen.getByText(/쓴 글은 삭제했어요/)).toBeInTheDocument()
    expect(sent).toEqual([{ postHandling: 'DELETE' }])
  })

  it('탈퇴 결과를 확인할 수 없으면 선택한 방식을 유지하고 다시 확인받는다', async () => {
    let first = true
    const sent = setup(() => (first ? ((first = false), Response.json({ code: 'INTERNAL_ERROR', message: '오류' }, { status: 500 })) : new Response(null, { status: 204 })))
    renderRoutes(routes, '/settings?step=withdraw')
    await userEvent.click(await screen.findByLabelText('익명으로 남기기'))
    await userEvent.click(screen.getByLabelText('위키 기여는 익명으로 남는다는 것을 확인했어요'))
    await userEvent.click(screen.getByRole('button', { name: '탈퇴 계속하기' }))
    await userEvent.click(await screen.findByRole('button', { name: '탈퇴하기' }))
    expect(await screen.findByText('탈퇴 결과를 확인하지 못했어요')).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('위키 기여는 익명으로 남는다는 것을 확인했어요'))
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('위키 기여가 익명으로 남는다는 것을 확인해 주세요')).toBeInTheDocument()
    expect(sent).toHaveLength(1)
    await userEvent.click(screen.getByLabelText('위키 기여는 익명으로 남는다는 것을 확인했어요'))
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    await userEvent.click(await screen.findByRole('button', { name: '탈퇴하기' }))
    await waitFor(() => expect(sent).toHaveLength(2))
    expect(sent[1]).toEqual({ postHandling: 'ANONYMIZE' })
  })

  it('취소하면 설정으로 돌아간다', async () => {
    setup()
    const { router } = renderRoutes(routes, '/settings?step=withdraw')
    await userEvent.click(await screen.findByRole('button', { name: '취소' }))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(await screen.findByRole('heading', { name: '프로필 편집' })).toBeInTheDocument()
  })

  it('성공 응답이 유실되어도 실제 세션이 끝났으면 다시 탈퇴를 보내지 않는다', async () => {
    const sent = setup(() => new Response(null, { status: 502 }), true)
    const { client, router } = renderRoutes(routes, '/settings?step=withdraw')
    await userEvent.click(await screen.findByLabelText('익명으로 남기기'))
    await userEvent.click(screen.getByLabelText('위키 기여는 익명으로 남는다는 것을 확인했어요'))
    await userEvent.click(screen.getByRole('button', { name: '탈퇴 계속하기' }))
    await userEvent.click(await screen.findByRole('button', { name: '탈퇴하기' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(sent).toHaveLength(1)
    expect(client.getQueryData(['me'])).toBeNull()
    expect(screen.getByText('로그인이 종료됐어요. 탈퇴 결과를 확인할 수 없어요.')).toBeInTheDocument()
  })

  it('설정에서 탈퇴로 이동하기 전에 수정 중인 입력을 계속 편집할 수 있다', async () => {
    setup()
    renderRoutes(routes, '/settings')
    const bio = await screen.findByRole('textbox', { name: '소개' })
    await userEvent.type(bio, '작성 중인 소개')
    await userEvent.click(screen.getByRole('link', { name: '탈퇴하기' }))
    await userEvent.click(await screen.findByRole('button', { name: '계속 수정' }))
    expect(bio).toHaveValue('작성 중인 소개')
    await userEvent.click(screen.getByRole('link', { name: '탈퇴하기' }))
    await userEvent.click(await screen.findByRole('button', { name: '버리고 나가기' }))
    expect(await screen.findByRole('heading', { name: '탈퇴하기 전에 확인해 주세요' })).toBeInTheDocument()
  })
})
