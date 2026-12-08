import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes } from '../../test/render'
import OnboardingPage from './OnboardingPage'

const newMember = { id: 9, nickname: null, bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: false }
const topics = [{ id: 1, slug: 'study', name: '공부' }, { id: 7, slug: 'development', name: '개발' }]
const tools = [{ id: 2, slug: 'claude', name: 'Claude' }]

const routes = [{ element: <AppLayout />, children: [{ path: '/onboarding', element: <OnboardingPage /> }, { path: '/', element: <h1>홈 화면</h1> }] }]

function setup(onboarding: (body: unknown) => Response) {
  let me: object = newMember
  const calls: unknown[] = []
  mockApi(async (url, init) => {
    const path = url.pathname.replace('/api/v1', '')
    if (path === '/auth/me') return Response.json(me)
    if (path === '/topics') return Response.json(topics)
    if (path === '/tools') return Response.json(tools)
    if (path === '/users/recommended') return Response.json([])
    if (path === '/auth/logout') {
      me = { status: 401 }
      return new Response(null, { status: 204 })
    }
    if (path === '/users/me/onboarding') {
      const body = JSON.parse(String(init.body))
      calls.push(body)
      const res = onboarding(body)
      if (res.ok) me = { ...newMember, nickname: body.nickname, onboarded: true }
      return res
    }
  })
  return calls
}

async function passConsent(nickname = '새로온하루') {
  await userEvent.type(await screen.findByLabelText('닉네임'), nickname)
  await userEvent.click(screen.getByRole('checkbox', { name: '만 14세 이상입니다' }))
  await userEvent.click(screen.getByRole('checkbox', { name: '이용 약관에 동의해요' }))
  await userEvent.click(screen.getByRole('checkbox', { name: '개인정보 처리방침을 확인했어요' }))
  await userEvent.click(screen.getByRole('checkbox', { name: '위키 기여와 재사용에 동의해요' }))
  await userEvent.click(screen.getByRole('button', { name: '동의하고 시작하기' }))
}

afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

describe('온보딩', () => {
  it('동의를 빠뜨리면 이유를 알리고 넘어가지 않는다', async () => {
    setup(() => Response.json({}))
    renderRoutes(routes, '/onboarding')
    await userEvent.type(await screen.findByLabelText('닉네임'), '새로온하루')
    await userEvent.click(screen.getByRole('checkbox', { name: '이용 약관에 동의해요' }))
    await userEvent.click(screen.getByRole('button', { name: '동의하고 시작하기' }))
    expect(screen.getByRole('alert')).toHaveTextContent('만 14세 이상만 가입할 수 있어요')
    expect(screen.getByRole('checkbox', { name: '만 14세 이상입니다' })).toHaveAttribute('aria-invalid', 'true')
    await userEvent.click(screen.getByRole('checkbox', { name: '만 14세 이상입니다' }))
    await userEvent.click(screen.getByRole('button', { name: '동의하고 시작하기' }))
    expect(screen.getByRole('alert')).toHaveTextContent('개인정보 처리방침을 확인해야 가입할 수 있어요')
    for (const [name, doc] of [['이용 약관', 'terms'], ['개인정보 처리방침', 'privacy'], ['위키 기여와 재사용', 'license']]) {
      const link = screen.getByRole('link', { name: `${name} 새 탭에서 보기` })
      expect(link).toHaveAttribute('href', `/guide/${doc}`)
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener')
    }
    expect(screen.getByRole('heading', { name: '처음 오셨네요' })).toBeInTheDocument()
  })

  it('고른 주제와 도구로 저장하고 사람 추천 단계로 간다', async () => {
    const calls = setup(() => Response.json({}))
    renderRoutes(routes, '/onboarding')
    await passConsent()
    await userEvent.click(await screen.findByRole('button', { name: '개발' }))
    expect(screen.getByText('1개 골랐어요')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '다음' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Claude' }))
    await userEvent.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByRole('heading', { name: '요즘 활발한 사람들을 팔로우해 보세요' })).toHaveFocus()
    expect(calls).toEqual([{ nickname: '새로온하루', topicIds: [7], toolIds: [2], agreed: true, termsVersion: '2026-12-08', ageConfirmed: true }])
  })

  it('주제를 고르지 않고 건너뛰면 빈 목록으로 저장하고 원래 위치로 돌아간다', async () => {
    const calls = setup(() => Response.json({}))
    sessionStorage.setItem('seomeoki.loginReturnTo', '/')
    const { router } = renderRoutes(routes, '/onboarding')
    await passConsent()
    await userEvent.click(await screen.findByRole('button', { name: '건너뛰기' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(calls).toEqual([{ nickname: '새로온하루', topicIds: [], toolIds: [], agreed: true, termsVersion: '2026-12-08', ageConfirmed: true }])
  })

  it('이미 쓰는 닉네임이면 첫 단계로 돌아가 오류를 보여 준다', async () => {
    setup(() => Response.json({ code: 'NICKNAME_TAKEN', message: '이미 쓰고 있는 닉네임입니다', fieldErrors: [] }, { status: 409 }))
    renderRoutes(routes, '/onboarding')
    await passConsent()
    await userEvent.click(await screen.findByRole('button', { name: '고르지 않고 넘어가기' }))
    await userEvent.click(await screen.findByRole('button', { name: '고르지 않고 넘어가기' }))
    expect(await screen.findByText('이미 쓰고 있는 닉네임입니다')).toBeInTheDocument()
    expect(screen.getByLabelText('닉네임')).toHaveAttribute('aria-invalid', 'true')
  })

  it('서버가 나이 확인을 거절하면 동의 단계로 돌아가 해당 항목을 표시한다', async () => {
    setup(() => Response.json({ code: 'INVALID_INPUT', message: '입력을 확인해 주세요', fieldErrors: [{ field: 'ageConfirmed', message: '만 14세 이상만 가입할 수 있습니다' }] }, { status: 400 }))
    renderRoutes(routes, '/onboarding')
    await passConsent()
    await userEvent.click(await screen.findByRole('button', { name: '고르지 않고 넘어가기' }))
    await userEvent.click(await screen.findByRole('button', { name: '고르지 않고 넘어가기' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('만 14세 이상인지 다시 확인해 주세요')
    expect(screen.getByRole('checkbox', { name: '만 14세 이상입니다' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: '만 14세 이상입니다' })).toHaveAttribute('aria-invalid', 'true')
  })

  it('가입하지 않고 둘러보면 로그아웃하고 홈으로 간다', async () => {
    setup(() => Response.json({}))
    const { router } = renderRoutes(routes, '/onboarding')
    await userEvent.click(await screen.findByRole('button', { name: '가입하지 않고 둘러보기' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })
})
