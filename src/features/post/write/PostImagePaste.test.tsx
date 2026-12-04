import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { mockApi, renderWithRouter } from '../../../test/render'
import { emptyForm } from './form'
import { PostForm } from './PostForm'

const me = { id: 1, nickname: '회원', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true } as const
const image = new File(['이미지'], 'capture.png', { type: 'image/png' })

function openWriter(put: () => Response | Promise<Response>, imageUrls: string[] = []) {
  mockApi((url) => {
    if (url.pathname === '/api/v1/files/presign') return Response.json({
      uploadUrl: '/upload', method: 'PUT', headers: {}, fileUrl: '/images/capture.png',
    })
    if (url.pathname === '/upload') return put()
    return Response.json([])
  })
  renderWithRouter(<PostForm me={me} initial={{ ...emptyForm('STORY'), imageUrls }} onBack={() => {}} />)
  return screen.getByRole('textbox', { name: '내용' })
}

afterEach(() => vi.unstubAllGlobals())

it('글자와 이미지 파일을 구분하고 업로드 실패 후 다시 올린 이미지를 미리 본다', async () => {
  const put = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(new Response())
  const body = openWriter(put)
  const user = userEvent.setup()
  await user.click(body)
  await user.paste('붙여 넣은 글')
  expect(body).toHaveValue('붙여 넣은 글')
  expect(put).not.toHaveBeenCalled()
  expect(fireEvent.paste(body, { clipboardData: {
    files: [], items: [{ kind: 'file', type: image.type, getAsFile: () => image }],
  } })).toBe(false)
  await user.click(await screen.findByRole('button', { name: 'capture.png 다시 올리기' }))
  await screen.findByText('이미지 1')
  await user.clear(body)
  await user.click(screen.getByRole('tab', { name: '미리보기' }))
  expect(screen.getByRole('img', { name: '첨부 이미지 1' })).toHaveAttribute('src', '/images/capture.png')
  expect(put).toHaveBeenCalledTimes(2)
})

it('남은 한 장만 올리고 미리보기로 이동해도 업로드가 끝날 때까지 게시를 막는다', async () => {
  let finish!: (response: Response) => void
  const put = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve }))
  const body = openWriter(put, Array.from({ length: 9 }, (_, i) => `/images/${i}.png`))
  fireEvent.paste(body, { clipboardData: { files: [image, image], items: [] } })
  expect(await screen.findByText('이미지는 10장까지 첨부할 수 있어요')).toBeVisible()
  const publish = screen.getByRole('button', { name: '홈에 올리기' })
  expect(publish).toBeDisabled()
  const user = userEvent.setup()
  await user.click(screen.getByRole('tab', { name: '미리보기' }))
  finish(new Response())
  await waitFor(() => expect(publish).toBeEnabled())
  expect(put).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('img', { name: '첨부 이미지 10' })).toBeVisible()
})
