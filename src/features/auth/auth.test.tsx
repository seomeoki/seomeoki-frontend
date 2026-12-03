import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import { fetchMe, peekReturnTo, startLogin, takeReturnTo, useLoginPrompt, useMe } from '.'

const member = { id: 1, nickname: '디자인하는하루', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true }

function Page() {
  const requestLogin = useLoginPrompt()
  const { data: viewer } = useMe()
  return viewer ? <p>회원 기능</p> : <button type="button" onClick={() => requestLogin('좋아요를 누르려면 로그인해 주세요')}>좋아요</button>
}

const routes = [
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <h1>홈</h1> },
      { path: '/posts/:id', element: <Page /> },
      { path: '/write', handle: 'member', element: <h1>글쓰기</h1> },
      { path: '/guide/:doc', element: <h1>안내 문서</h1> },
      { path: '/onboarding', element: <h1>온보딩</h1> },
      { path: '/login', element: <h1>로그인 화면</h1> },
    ],
  },
]

afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

describe('현재 사용자', () => {
  it('401이면 방문자로 본다', async () => {
    mockApi(() => unauthorized())
    await expect(fetchMe()).resolves.toBeNull()
  })

  it('다른 오류는 그대로 던진다', async () => {
    mockApi(() => Response.json({ code: 'INTERNAL_ERROR', message: '오류' }, { status: 500 }))
    await expect(fetchMe()).rejects.toMatchObject({ status: 500 })
  })
})

describe('로그인 뒤 돌아갈 위치', () => {
  it('같은 사이트 경로만 받아 한 번만 꺼낸다', () => {
    vi.stubGlobal('location', { assign: vi.fn() })
    startLogin('google', '/posts/3?tab=tried')
    expect(window.location.assign).toHaveBeenCalledWith('/oauth2/authorization/google')
    expect(peekReturnTo()).toBe('/posts/3?tab=tried')
    expect(takeReturnTo()).toBe('/posts/3?tab=tried')
    expect(takeReturnTo()).toBeNull()
    sessionStorage.setItem('seomeoki.loginReturnTo', '//evil.example')
    expect(takeReturnTo()).toBeNull()
  })
})

describe('공통 레이아웃의 로그인 처리', () => {
  it('방문자가 로그인이 필요한 동작을 누르면 이유를 담은 창을 띄우고 닫으면 단추로 포커스가 돌아간다', async () => {
    mockApi(() => unauthorized())
    renderRoutes(routes, '/posts/3')
    const like = await screen.findByRole('button', { name: '좋아요' })
    await userEvent.click(like)
    const dialog = await screen.findByRole('dialog', { name: '좋아요를 누르려면 로그인해 주세요' })
    expect(dialog).toHaveTextContent('구글로 계속하기')
    await userEvent.click(screen.getByRole('button', { name: '닫기' }))
    expect(like).toHaveFocus()
  })

  const pendingMember = () => Response.json({ ...member, nickname: null, onboarded: false })

  it('가입 전 공개 글은 읽을 수 있고 쓰기 동작을 누르면 온보딩으로 간다', async () => {
    mockApi((url) => {
      if (url.pathname === '/api/v1/auth/me') return pendingMember()
    })
    const { router } = renderRoutes(routes, '/posts/3')
    await userEvent.click(await screen.findByRole('button', { name: '좋아요' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/onboarding'))
    expect(peekReturnTo()).toBe('/posts/3')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('가입 전 작성 주소는 온보딩으로 보내고 작성할 위치는 남긴다', async () => {
    mockApi(() => pendingMember())
    const { router } = renderRoutes(routes, '/write?type=TIP')
    expect(await screen.findByRole('heading', { name: '온보딩' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/onboarding')
    expect(peekReturnTo()).toBe('/write?type=TIP')
  })

  it('첫 로그인은 온보딩으로 보내지만 안내 문서는 직접 열 수 있다', async () => {
    vi.stubGlobal('location', { assign: vi.fn() })
    startLogin('kakao', '/posts/3')
    mockApi(() => pendingMember())
    const { router } = renderRoutes(routes, '/')
    expect(await screen.findByRole('heading', { name: '온보딩' })).toBeInTheDocument()
    for (const doc of ['terms', 'privacy', 'license']) {
      await router.navigate('/guide/' + doc)
      expect(await screen.findByRole('heading', { name: '안내 문서' })).toBeInTheDocument()
    }
    await router.navigate('/')
    expect(await screen.findByRole('heading', { name: '홈' })).toBeInTheDocument()
    expect(peekReturnTo()).toBe('/posts/3')
  })

  it('로그인한 회원은 맡겨 둔 위치로 돌아가고 알림 수를 메뉴에 보여 준다', async () => {
    sessionStorage.setItem('seomeoki.loginReturnTo', '/posts/3')
    mockApi((url) => {
      if (url.pathname === '/api/v1/auth/me') return Response.json(member)
      if (url.pathname === '/api/v1/notifications/unread-count') return Response.json({ count: 3 })
    })
    const { router } = renderRoutes(routes, '/')
    await waitFor(() => expect(router.state.location.pathname).toBe('/posts/3'))
    expect(sessionStorage.getItem('seomeoki.loginReturnTo')).toBeNull()
    expect((await screen.findAllByText('3개 안 읽음', { exact: false })).length).toBeGreaterThan(0)
  })

  it('소셜 로그인 실패로 돌아오면 로그인 화면으로 보낸다', async () => {
    mockApi(() => unauthorized())
    const { router } = renderRoutes(routes, '/?loginError=true')
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  })
})
