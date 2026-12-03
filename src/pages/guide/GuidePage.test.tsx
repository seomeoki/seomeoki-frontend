import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import { ErrorScreen } from '../error/ErrorScreen'
import { errorKind } from '../error/errorKind'
import { ApiError } from '../../shared/api'
import GuidePage from './GuidePage'

afterEach(() => vi.unstubAllGlobals())

describe('안내', () => {
  it('비회원이 신고 주소와 메일을 확인한다', async () => {
    mockApi(() => unauthorized())
    renderRoutes([{ path: '/guide/:doc', element: <GuidePage /> }], '/guide/privacy')
    await userEvent.click(await screen.findByRole('link', { name: '신고 및 문의' }))
    expect(await screen.findByRole('heading', { level: 1, name: '신고 및 문의' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'devjack050700@gmail.com' })).toHaveAttribute('href', 'mailto:devjack050700@gmail.com')
  })

  it('종전 방침을 직접 열고 현재 방침으로 돌아간다', async () => {
    mockApi(() => unauthorized())
    renderRoutes([
      { path: '/guide/previous/:doc', element: <GuidePage /> },
      { path: '/guide/:doc', element: <GuidePage /> },
    ], '/guide/previous/privacy')
    expect(await screen.findByRole('heading', { level: 1, name: '이전 개인정보 처리방침' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: '2026년 12월 3일 개인정보 처리방침 보기' }))
    await userEvent.click(screen.getByRole('link', { name: '2026년 12월 4일 개인정보 처리방침 보기' }))
    expect(screen.getByRole('link', { name: '2026년 12월 3일 개인정보 처리방침 보기' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: '현재 안내 보기' }))
    expect(await screen.findByRole('heading', { level: 1, name: '개인정보 처리방침' })).toBeInTheDocument()
  })

  it('위키 재사용 안내와 권리침해 절차를 로그인 없이 확인한다', async () => {
    mockApi(() => unauthorized())
    const { router } = renderRoutes([{ path: '/guide/:doc', element: <GuidePage /> }], '/guide/rules')
    expect(await screen.findByRole('heading', { name: '이용 규칙', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '이용 규칙' })).toHaveAttribute('aria-current', 'page')
    await userEvent.click(screen.getByRole('link', { name: '위키 기여와 재사용' }))
    expect(router.state.location.pathname).toBe('/guide/license')
    expect(await screen.findByRole('heading', { name: '써머키 밖에서 이용할 때' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: '권리침해 신고와 이의제기' }))
    expect(await screen.findByRole('link', { name: '법정 서식과 첨부자료' })).toHaveAttribute('href', expect.stringContaining('law.go.kr'))
  })
})

describe('오류 화면', () => {
  it('응답에 맞는 오류 화면을 고른다', () => {
    const err = (status: number, code = 'X') => new ApiError(status, { code, message: '' })
    expect(errorKind(err(0))).toBe('network')
    expect(errorKind(err(429, 'RATE_LIMITED'))).toBe('rateLimited')
    expect(errorKind(err(503))).toBe('maintenance')
    expect(errorKind(err(403, 'FORBIDDEN'))).toBe('forbidden')
    expect(errorKind(err(403, 'POST_HIDDEN'))).toBe('forbidden')
    expect(errorKind(err(500))).toBe('server')
    expect(errorKind(new Error('boom'))).toBe('unexpected')
  })

  it('다시 할 수 있으면 다시 시도를, 제한된 계정은 알림 보기를 둔다', async () => {
    const retry = vi.fn()
    renderRoutes([{ path: '/', element: <ErrorScreen kind="network" onRetry={retry} /> }], '/')
    await userEvent.click(await screen.findByRole('button', { name: '다시 시도' }))
    expect(retry).toHaveBeenCalled()
    renderRoutes([{ path: '/', element: <ErrorScreen kind="restricted" /> }], '/')
    expect(await screen.findByRole('link', { name: '알림 보기' })).toHaveAttribute('href', '/notifications')
  })
})
