import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import SettingsPage from './SettingsPage'

const me = { id: 1, nickname: '디자인하는하루', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true }
const profile = { ...me, bio: '소개', topics: [], tools: [{ id: 2, slug: 'claude', name: 'Claude' }], createdAt: '', followerCount: 0, followingCount: 0, following: false }
const routes = [{
  element: <AppLayout />,
  children: [
    { path: '/settings', element: <SettingsPage /> },
    { path: '/users/:nickname', element: <h1>프로필 화면</h1> },
    { path: '/', element: <h1>홈 화면</h1> },
  ],
}]

function setup({
  viewer = me as object | null,
  patch = (body: Record<string, unknown>) => Response.json({ ...profile, ...body }),
  presign = () => Response.json({ uploadUrl: '/profile-upload', method: 'PUT', headers: {}, fileUrl: '/images/photo.png' }),
  upload = (): Response | Promise<Response> => new Response(),
} = {}) {
  const bodies: unknown[] = []
  mockApi((url, init) => {
    const path = decodeURIComponent(url.pathname.replace('/api/v1', ''))
    if (path === '/auth/me') return viewer ? Response.json(viewer) : unauthorized()
    if (path === '/notifications/unread-count') return Response.json({ count: 0 })
    if (path === '/tools') return Response.json([{ id: 1, slug: 'chatgpt', name: 'ChatGPT' }, { id: 2, slug: 'claude', name: 'Claude' }])
    if (path === '/files/presign') return presign()
    if (path === '/profile-upload') return upload()
    if (path === '/auth/logout') {
      viewer = null
      return new Response(null, { status: 204 })
    }
    if (path === '/users/me' && init.method === 'PATCH') {
      const body = JSON.parse(String(init.body))
      bodies.push(body)
      return patch(body)
    }
    if (path === '/users/디자인하는하루') return Response.json(profile)
  })
  return bodies
}

afterEach(() => vi.unstubAllGlobals())

describe('프로필 편집과 설정', () => {
  it('방문자에게는 로그인 안내를 보여 준다', async () => {
    setup({ viewer: null })
    renderRoutes(routes, '/settings')
    expect(await screen.findByText('로그인한 뒤에 볼 수 있어요')).toBeInTheDocument()
  })

  it('고친 값을 저장하고 내 프로필로 간다', async () => {
    const bodies = setup()
    const { router } = renderRoutes(routes, '/settings')
    const bio = await screen.findByLabelText('소개')
    await userEvent.clear(bio)
    await userEvent.type(bio, '화면 문구를 다듬어요')
    await userEvent.click(screen.getByRole('button', { name: 'ChatGPT' }))
    await userEvent.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/users/%EB%94%94%EC%9E%90%EC%9D%B8%ED%95%98%EB%8A%94%ED%95%98%EB%A3%A8'))
    expect(bodies).toEqual([{ nickname: '디자인하는하루', bio: '화면 문구를 다듬어요', profileImageUrl: '', toolIds: [2, 1], topicIds: [] }])
  })

  it('이미 쓰는 닉네임이면 입력칸에 오류를 보여 주고 입력을 유지한다', async () => {
    setup({ patch: () => Response.json({ code: 'NICKNAME_TAKEN', message: '이미 쓰고 있는 닉네임입니다', fieldErrors: [] }, { status: 409 }) })
    renderRoutes(routes, '/settings')
    const nickname = await screen.findByLabelText('닉네임')
    await userEvent.clear(nickname)
    await userEvent.type(nickname, '코드리뷰하는곰')
    await userEvent.click(screen.getByRole('button', { name: '저장' }))
    expect(await screen.findByText('이미 다른 사람이 쓰는 닉네임이에요. 다른 이름을 적어 주세요')).toBeInTheDocument()
    expect(nickname).toHaveValue('코드리뷰하는곰')
    expect(nickname).toHaveFocus()
  })

  it('저장에 실패하면 입력을 둔 채 다시 시도를 보여 준다', async () => {
    setup({ patch: () => Response.json({ code: 'INTERNAL_ERROR', message: '오류', fieldErrors: [] }, { status: 500 }) })
    renderRoutes(routes, '/settings')
    await userEvent.type(await screen.findByLabelText('소개'), ' 추가')
    await userEvent.click(screen.getByRole('button', { name: '저장' }))
    expect(await screen.findByText('저장하지 못했어요. 입력한 내용은 그대로 있어요')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
    expect(screen.getByLabelText('소개')).toHaveValue('소개 추가')
  })

  it('저장하지 않고 나가려 하면 확인을 받는다', async () => {
    setup()
    const { router } = renderRoutes(routes, '/settings')
    await userEvent.type(await screen.findByLabelText('소개'), ' 추가')
    await userEvent.click(screen.getByRole('link', { name: '내 프로필로 돌아가기' }))
    expect(await screen.findByRole('dialog', { name: '수정한 내용을 버릴까요?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '계속 수정' }))
    expect(router.state.location.pathname).toBe('/settings')
    await userEvent.click(screen.getByRole('link', { name: '내 프로필로 돌아가기' }))
    await userEvent.click(await screen.findByRole('button', { name: '버리고 나가기' }))
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/settings'))
  })

  it.each(['파일 선택', '붙여넣기'])('첫 사진을 %s 방식으로 올리는 동안 이동을 보류하고 같은 사진을 저장한다', async (method) => {
    let finish!: (response: Response) => void
    const upload = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve }))
    const bodies = setup({ upload })
    const { router } = renderRoutes(routes, '/settings')
    const user = userEvent.setup()
    const photo = await screen.findByRole('group', { name: '프로필 사진' })
    const image = new File(['사진'], 'photo.png', { type: 'image/png' })
    const beforeUnload = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    expect(beforeUnload()).toBe(true)

    if (method === '파일 선택') await user.upload(screen.getByLabelText('프로필 사진 파일'), image)
    else fireEvent.paste(photo, { clipboardData: { files: [image], items: [] } })
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1))
    expect(beforeUnload()).toBe(false)
    await user.click(screen.getByRole('link', { name: '탈퇴하기' }))
    expect(await screen.findByText(/올리는 중인 프로필 사진은 복구할 수 없어요/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: '계속 수정' }))
    expect(router.state.location.search).toBe('')
    await user.click(screen.getByRole('link', { name: '내 프로필로 돌아가기' }))
    expect(await screen.findByText(/올리는 중인 프로필 사진은 복구할 수 없어요/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: '계속 수정' }))
    expect(router.state.location.pathname).toBe('/settings')
    expect(screen.getByRole('button', { name: '저장' })).toBeDisabled()

    finish(new Response())
    await waitFor(() => expect(photo.querySelector('img')).toHaveAttribute('src', '/images/photo.png'))
    expect(beforeUnload()).toBe(false)
    await user.click(screen.getByRole('button', { name: '저장' }))
    await screen.findByRole('heading', { name: '프로필 화면' })
    expect(bodies).toEqual([expect.objectContaining({ profileImageUrl: '/images/photo.png' })])
    expect(beforeUnload()).toBe(true)
  })

  it('사진 업로드 실패 뒤 다른 수정이 없으면 확인 없이 돌아간다', async () => {
    setup({ upload: () => new Response(null, { status: 503 }) })
    renderRoutes(routes, '/settings')
    const user = userEvent.setup()
    const file = await screen.findByLabelText('프로필 사진 파일')
    await user.upload(file, new File(['사진'], 'photo.png', { type: 'image/png' }))
    expect(await screen.findByText('사진을 올리지 못했어요')).toBeVisible()
    await user.click(screen.getByRole('link', { name: '내 프로필로 돌아가기' }))
    expect(await screen.findByRole('heading', { name: '프로필 화면' })).toBeVisible()
  })

  it.each([true, false])('사진 횟수 제한 뒤 날짜 안내와 프로필 저장을 처리한다 (Retry-After: %s)', async (hasRetry) => {
    const retryAt = new Date(2026, 10, 15, 13, 12, 11)
    const headers: HeadersInit = hasRetry ? { 'Retry-After': retryAt.toUTCString() } : {}
    const bodies = setup({ presign: () => Response.json({ code: 'RATE_LIMITED' }, { status: 429, headers }) })
    renderRoutes(routes, '/settings')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('소개'), ' 수정')
    const nickname = screen.getByLabelText('닉네임')
    await user.clear(nickname)
    await user.type(nickname, '새닉네임')
    await user.upload(screen.getByLabelText('프로필 사진 파일'), new File(['사진'], 'photo.png', { type: 'image/png' }))
    const message = await screen.findByText(/사진 업로드 횟수 제한에 도달했어요/)
    expect(message).toHaveTextContent('바꾼 닉네임과 소개는 지금 저장할 수 있어요')
    if (hasRetry) expect(message).toHaveTextContent(/11월 15일.*1:12:11부터 다시 올릴 수 있어요/)
    else {
      expect(message).toHaveTextContent('잠시 뒤 다시 올려 주세요')
      expect(message).not.toHaveTextContent('부터')
    }
    await user.click(screen.getByRole('button', { name: '저장' }))
    await screen.findByRole('heading', { name: '프로필 화면' })
    expect(bodies).toEqual([expect.objectContaining({ nickname: '새닉네임', bio: '소개 수정', profileImageUrl: '' })])
  })

  it('로그아웃을 확인하면 홈으로 간다', async () => {
    setup()
    const { router } = renderRoutes(routes, '/settings')
    await userEvent.click(await screen.findByRole('button', { name: '로그아웃' }))
    await userEvent.click(screen.getAllByRole('button', { name: '로그아웃' }).at(-1)!)
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })
})
