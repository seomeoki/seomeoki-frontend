import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import LoginPage from '../../pages/login/LoginPage'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import { fetchMe, peekReturnTo, startLogin, takeReturnTo, useLoginPrompt, useMe } from '.'

const member = { id: 1, nickname: '디자인하는하루', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true }
const providers = [
  { name: '카카오 로그인', provider: 'kakao' },
  { name: '네이버 로그인', provider: 'naver' },
  { name: 'Google로 로그인', provider: 'google' },
]

function expectLoginButtons(container: HTMLElement) {
  const buttons = within(container).getAllByRole('button', { name: /로그인/ })
  expect(buttons).toHaveLength(providers.length)
  providers.forEach(({ name }, index) => expect(buttons[index]).toHaveAccessibleName(name))
}

function expectPendingNaver(buttons: HTMLElement[]) {
  expect(buttons).toHaveLength(providers.length)
  for (const button of buttons) expect(button).toBeDisabled()
  expect(buttons[1]).toHaveAttribute('aria-busy', 'true')
}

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
      { path: '/login', element: <LoginPage /> },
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
    expectLoginButtons(dialog)
    expect(within(dialog).getByRole('button', { name: '카카오 로그인' })).toHaveFocus()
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

  it.each(providers)('로그인 안내 창에서 $name 선택 시 보던 위치를 기억하고 인증을 시작한다', async ({ name, provider }) => {
    mockApi(() => unauthorized())
    const returnTo = '/posts/3?tab=tried#reply'
    renderRoutes(routes, returnTo)
    await userEvent.click(await screen.findByRole('button', { name: '좋아요' }))
    const button = await screen.findByRole('button', { name })
    vi.stubGlobal('location', { assign: vi.fn() })
    await userEvent.click(button)
    expect(window.location.assign).toHaveBeenCalledExactlyOnceWith(`/oauth2/authorization/${provider}`)
    expect(peekReturnTo()).toBe(returnTo)
  })

  it('로그인 화면에서 인증을 중복 시작하지 않고 브라우저로 돌아오면 다시 선택할 수 있다', async () => {
    mockApi(() => unauthorized())
    renderRoutes(routes, '/login')
    const main = await screen.findByRole('main')
    expectLoginButtons(main)
    const kakao = within(main).getByRole('button', { name: '카카오 로그인' })
    const naver = within(main).getByRole('button', { name: '네이버 로그인' })
    vi.stubGlobal('location', { assign: vi.fn() })
    await userEvent.dblClick(kakao)
    expect(within(main).getByRole('button', { busy: true })).toBe(kakao)
    expect(kakao).toHaveTextContent('로그인하는 중')
    await userEvent.click(naver)
    expect(window.location.assign).toHaveBeenCalledExactlyOnceWith('/oauth2/authorization/kakao')

    fireEvent(window, new window.PageTransitionEvent('pageshow', { persisted: true }))
    expect(within(main).queryByRole('button', { busy: true })).toBeNull()
    expectLoginButtons(main)
    await userEvent.click(naver)
    expect(window.location.assign).toHaveBeenNthCalledWith(2, '/oauth2/authorization/naver')
  })

  it('인증 응답이 10초 넘게 걸려도 다른 제공자의 인증을 시작하지 않는다', async () => {
    mockApi(() => unauthorized())
    renderRoutes(routes, '/login')
    const buttons = within(await screen.findByRole('main')).getAllByRole('button')
    const [kakao, naver] = buttons
    vi.stubGlobal('location', { assign: vi.fn() })
    vi.useFakeTimers()
    try {
      fireEvent.click(kakao)
      act(() => { vi.advanceTimersByTime(12000) })
      fireEvent(window, new window.PageTransitionEvent('pageshow', { persisted: false }))
      for (const button of buttons) expect(button).toBeDisabled()
      expect(kakao).toHaveAttribute('aria-busy', 'true')
      fireEvent.click(naver)
      expect(window.location.assign).toHaveBeenCalledExactlyOnceWith('/oauth2/authorization/kakao')
    } finally {
      vi.useRealTimers()
    }
  })

  it('로그인 창을 다시 열어도 진행 중인 인증을 유지하고 닫힌 동안 이동이 실패하면 재시도할 수 있다', async () => {
    mockApi(() => unauthorized())
    const navigation = new EventTarget()
    vi.stubGlobal('navigation', navigation)
    const assign = vi.fn()
    vi.stubGlobal('location', { assign })
    const returnTo = '/posts/3?tab=tried#reply'
    renderRoutes(routes, returnTo)
    const like = await screen.findByRole('button', { name: '좋아요' })
    await userEvent.click(like)
    let dialog = within(screen.getByRole('dialog'))
    await userEvent.click(dialog.getByRole('button', { name: '네이버 로그인' }))
    await userEvent.click(dialog.getByRole('button', { name: '닫기' }))
    await userEvent.click(like)
    dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByRole('button', { name: '닫기' })).toHaveFocus()
    await userEvent.click(dialog.getByRole('button', { name: '카카오 로그인' }))
    expect(assign).toHaveBeenCalledExactlyOnceWith('/oauth2/authorization/naver')
    expect(peekReturnTo()).toBe(returnTo)
    expectPendingNaver(dialog.getAllByRole('button', { name: /로그인/ }))
    await userEvent.click(dialog.getByRole('button', { name: '닫기' }))
    act(() => { navigation.dispatchEvent(new Event('navigateerror')) })
    await userEvent.click(like)
    dialog = within(screen.getByRole('dialog'))
    expect(dialog.queryByRole('button', { busy: true })).toBeNull()
    await userEvent.click(dialog.getByRole('button', { name: '카카오 로그인' }))
    expect(assign).toHaveBeenCalledTimes(2)
    expect(assign).toHaveBeenLastCalledWith('/oauth2/authorization/kakao')
    expect(peekReturnTo()).toBe(returnTo)
  })

  it.each(['본문', '안내 창'])('로그인 화면의 %s에서 인증을 시작하면 두 곳에서 같은 제공자를 기다리고 복귀 위치를 유지한다', async (from) => {
    mockApi(() => unauthorized())
    const returnTo = '/posts/3?tab=tried#reply'
    sessionStorage.setItem('seomeoki.loginReturnTo', returnTo)
    const assign = vi.fn()
    vi.stubGlobal('location', { assign })
    renderRoutes(routes, '/login')
    const main = within(await screen.findByRole('main'))
    const open = within(screen.getByRole('banner')).getAllByRole('button', { name: '로그인' })[0]
    if (from === '본문') await userEvent.click(main.getByRole('button', { name: '네이버 로그인' }))
    await userEvent.click(open)
    const dialog = within(screen.getByRole('dialog'))
    if (from === '안내 창') await userEvent.click(dialog.getByRole('button', { name: '네이버 로그인' }))
    expect(peekReturnTo()).toBe(returnTo)
    expectPendingNaver(dialog.getAllByRole('button', { name: /로그인/ }))
    await userEvent.click(dialog.getByRole('button', { name: 'Google로 로그인' }))
    await userEvent.click(dialog.getByRole('button', { name: '닫기' }))
    expectPendingNaver(main.getAllByRole('button', { name: /로그인/ }))
    await userEvent.click(main.getByRole('button', { name: '카카오 로그인' }))
    expect(assign).toHaveBeenCalledExactlyOnceWith('/oauth2/authorization/naver')
  })

  it('인증 화면을 열지 못하면 오류를 알리고 같은 제공자로 다시 시도할 수 있다', async () => {
    mockApi(() => unauthorized())
    renderRoutes(routes, '/login')
    const kakao = await screen.findByRole('button', { name: '카카오 로그인' })
    const assign = vi.fn().mockImplementationOnce(() => { throw new Error('이동 실패') })
    vi.stubGlobal('location', { assign })
    await userEvent.click(kakao)
    expect(await screen.findByRole('alert')).toHaveTextContent('다시 시도')
    expect(kakao).toBeEnabled()
    await userEvent.click(kakao)
    expect(assign).toHaveBeenNthCalledWith(2, '/oauth2/authorization/kakao')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(kakao).toHaveAttribute('aria-busy', 'true')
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

  it('소셜 로그인 실패 후 로그인 화면에서 저장한 위치를 유지하며 다시 시도한다', async () => {
    mockApi(() => unauthorized())
    const returnTo = '/posts/3?tab=tried#reply'
    sessionStorage.setItem('seomeoki.loginReturnTo', returnTo)
    const { router } = renderRoutes(routes, '/?loginError=true')
    expect(await screen.findByRole('alert')).toHaveTextContent('로그인을 끝내지 못했어요')
    expect(router.state.location.pathname).toBe('/login')
    const google = screen.getByRole('button', { name: 'Google로 로그인' })
    vi.stubGlobal('location', { assign: vi.fn() })
    await userEvent.click(google)
    expect(window.location.assign).toHaveBeenCalledExactlyOnceWith('/oauth2/authorization/google')
    expect(peekReturnTo()).toBe(returnTo)
  })
})
