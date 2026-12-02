import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockApi, renderRoutes, unauthorized } from '../test/render'
import { RouteError } from './RouteError'
import { routes } from './router'
import { BottomTab } from './layout/BottomTab'
import { SideMenu } from './layout/SideMenu'

function renderAt(path: string) {
  renderRoutes(routes, path)
}

beforeEach(() => {
  mockApi(() => unauthorized())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('라우터', () => {
  it.each([
    ['/topics/study', '주제별 공간'],
    ['/posts/12/edit', '글 수정'],
    ['/wiki/claude/history', '수정 이력'],
    ['/guide/privacy', '개인정보 처리방침'],
  ])('%s 주소의 화면을 지연 로딩한다', async (path, title) => {
    renderAt(path)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
  })

  it('없는 주소는 찾을 수 없음 화면과 홈으로 가는 단추를 보여 준다', async () => {
    renderAt('/no/such/page')
    expect(await screen.findByRole('heading', { name: '찾을 수 없는 페이지예요' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '홈으로 가기' })).toHaveAttribute('href', '/')
  })

  it('없는 안내 문서도 찾을 수 없음으로 처리한다', async () => {
    renderAt('/guide/unknown')
    expect(await screen.findByRole('heading', { name: '찾을 수 없는 페이지예요' })).toBeInTheDocument()
  })
})

describe('오류 경계', () => {
  it('화면에서 예상하지 못한 오류가 나면 다시 불러오기 단추를 보여 준다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    function Broken(): never {
      throw new Error('boom')
    }
    const router = createMemoryRouter([{ path: '/', element: <Broken />, errorElement: <RouteError /> }])
    render(<RouterProvider router={router} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('화면을 불러오지 못했어요')
    expect(screen.getByRole('button', { name: '다시 불러오기' })).toBeInTheDocument()
    vi.restoreAllMocks()
  })
})

describe('주 메뉴', () => {
  function renderMenu(ui: React.ReactNode) {
    const router = createMemoryRouter([{ path: '*', element: ui }], { initialEntries: ['/notifications'] })
    render(<RouterProvider router={router} />)
  }

  it('방문자에게는 알림과 내 프로필 대신 로그인 단추를 보여 준다', () => {
    renderMenu(<BottomTab user={null} unreadCount={0} onLogin={() => {}} />)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['홈', '주제', '글쓰기', '로그인'])
  })

  it('회원에게는 현재 위치와 읽지 않은 알림 수를 보여 준다', () => {
    renderMenu(<SideMenu user={{ nickname: '민서' }} unreadCount={5} onLogin={() => {}} />)
    const alerts = screen.getByRole('link', { name: /알림/ })
    expect(alerts).toHaveAttribute('aria-current', 'page')
    expect(alerts).toHaveTextContent('5개 안 읽음')
    expect(screen.getByRole('link', { name: '내 프로필' })).toHaveAttribute('href', '/users/%EB%AF%BC%EC%84%9C')
  })
})
