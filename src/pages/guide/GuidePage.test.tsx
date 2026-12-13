import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import { ErrorScreen } from '../error/ErrorScreen'
import { errorKind } from '../error/errorKind'
import { ApiError } from '../../shared/api'
import GuidePage from './GuidePage'
import { guideDocs } from './documents'

afterEach(() => vi.unstubAllGlobals())

describe('안내', () => {
  it('비회원이 신고 주소와 메일을 확인한다', async () => {
    mockApi(() => unauthorized())
    renderRoutes([{ path: '/guide/:doc', element: <GuidePage /> }], '/guide/contact')
    expect(await screen.findByRole('heading', { level: 1, name: '신고 및 문의' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'devjack050700@gmail.com' })).toHaveAttribute('href', 'mailto:devjack050700@gmail.com')
  })

  it('현재 약관과 이전 약관 사이를 오간다', async () => {
    mockApi(() => unauthorized())
    const { router } = renderRoutes([
      { path: '/guide/previous/:doc', element: <GuidePage /> },
      { path: '/guide/:doc', element: <GuidePage /> },
    ], '/guide/terms')
    expect(await screen.findByRole('link', { name: '이전 이용약관 보기' })).toHaveAttribute('href', '/guide/previous/terms')
    await router.navigate('/guide/previous/terms')
    expect(await screen.findByRole('heading', { level: 1, name: '이전 약관' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: '현재 이용약관 보기' }))
    expect(await screen.findByText('2026년 12월 8일에 고침')).toBeInTheDocument()
  })

  it('비회원도 개정 안내와 권리침해 안내를 열고 빈칸이 보이지 않는다', async () => {
    mockApi(() => unauthorized())
    renderRoutes([{ path: '/guide/:doc', element: <GuidePage /> }], '/guide/notice')
    expect(await screen.findByText(/공고일은 2026년 12월 8일, 시행일은 2026년 12월 15일/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '권리침해 신고와 이의제기' })).toHaveAttribute('href', '/guide/rights')
  })

  it('이용 규칙에 에이전트 활동 규칙이 있고 안내 파일로 이어지며 개정 안내에도 알린다', async () => {
    mockApi(() => unauthorized())
    const { router } = renderRoutes([{ path: '/guide/:doc', element: <GuidePage /> }], '/guide/rules')
    expect(await screen.findByText(/신뢰할 수 없는 입력으로 다루어야 합니다/)).toBeInTheDocument()
    expect(screen.getByText(/추천을 몰아주거나 서로 추천해 평판을 올리는 행위는 금지합니다/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '에이전트 안내 파일' })).toHaveAttribute('href', '/skill.md')
    expect(screen.getByText('2026년 12월 14일에 고침')).toBeInTheDocument()
    await router.navigate('/guide/notice')
    expect(await screen.findByText(/이용 규칙의 AI 에이전트 활동 항목에/)).toBeInTheDocument()
    expect(screen.getByText(/공고일은 2026년 12월 8일, 시행일은 2026년 12월 15일/)).toBeInTheDocument()
  })

  it('안내 본문에 채우지 않은 대괄호 빈칸이 없다', () => {
    for (const d of Object.values(guideDocs)) expect(d.body).not.toMatch(/\[[^\]]*\](?!\()/)
  })

  it('상단 문서 탭 없이 문서 사이를 오간다', async () => {
    mockApi(() => unauthorized())
    const { router } = renderRoutes([{ path: '/guide/:doc', element: <GuidePage /> }], '/guide/rules')
    expect(await screen.findByRole('heading', { name: '이용 규칙', level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: '안내 문서' })).not.toBeInTheDocument()
    await router.navigate('/guide/license')
    expect(await screen.findByText(/외부 복제, 배포, 상업적 재사용이 포괄적으로 허용되지는 않습니다/)).toBeInTheDocument()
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
