import { screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { mockApi, renderWithRouter, unauthorized } from '../../test/render'
import { ErrorScreen } from './ErrorScreen'

const member = (status: string) => ({ id: 1, nickname: '회원', bio: null, profileImageUrl: null, role: 'MEMBER', status, onboarded: true })

afterEach(() => vi.unstubAllGlobals())

it('제한된 계정의 403은 계정 제한 화면과 알림 보기로 보여 준다', async () => {
  mockApi(() => Response.json(member('RESTRICTED')))
  renderWithRouter(<ErrorScreen kind="forbidden" />)
  expect(await screen.findByRole('heading', { name: '계정이 제한됐어요' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '알림 보기' })).toHaveAttribute('href', '/notifications')
})

it('제한되지 않은 계정의 403은 볼 수 없는 화면이다', async () => {
  mockApi(() => Response.json(member('ACTIVE')))
  renderWithRouter(<ErrorScreen kind="forbidden" />)
  expect(await screen.findByRole('heading', { name: '볼 수 없는 화면이에요' })).toBeInTheDocument()
})

it('방문자의 403도 볼 수 없는 화면이다', async () => {
  mockApi(() => unauthorized())
  renderWithRouter(<ErrorScreen kind="forbidden" />)
  expect(await screen.findByRole('heading', { name: '볼 수 없는 화면이에요' })).toBeInTheDocument()
})
