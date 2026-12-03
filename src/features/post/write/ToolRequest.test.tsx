import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { mockApi, renderWithRouter } from '../../../test/render'
import { ToolRequest } from './ToolRequest'

afterEach(() => vi.unstubAllGlobals())

it('기존 도구를 걸러 내고 실패한 요청은 같은 이름으로 다시 보낸다', async () => {
  const names: string[] = []
  mockApi((url, init) => {
    if (url.pathname !== '/api/v1/tool-requests' || init.method !== 'POST') return
    names.push(JSON.parse(String(init.body)).name)
    return names.length === 1
      ? Response.json({ code: 'UNAVAILABLE', message: '잠시 후 다시 시도해 주세요' }, { status: 503 })
      : Response.json({ id: 3, name: names[1] }, { status: 201 })
  })
  renderWithRouter(<ToolRequest tools={[{ id: 1, name: 'ChatGPT', slug: 'chatgpt' }]} />)
  const user = userEvent.setup()
  const open = screen.getByRole('button', { name: '목록에 없는 도구 요청' })
  await user.click(open)
  const name = screen.getByRole('textbox', { name: '도구 이름' })
  expect(name).toHaveFocus()
  await user.type(name, ' chatgpt {Enter}')
  expect(screen.getByText('이미 목록에 있는 도구예요')).toBeVisible()
  expect(names).toEqual([])
  await user.clear(name)
  await user.type(name, '  새 도구  {Enter}')
  expect(await screen.findByText('잠시 후 다시 시도해 주세요')).toBeVisible()
  expect(name).toHaveValue('  새 도구  ')
  await user.click(screen.getByRole('button', { name: '요청 보내기' }))
  expect(await screen.findByText('도구 추가를 요청했어요')).toBeVisible()
  expect(names).toEqual(['새 도구', '새 도구'])
  expect(open).toHaveFocus()
})
