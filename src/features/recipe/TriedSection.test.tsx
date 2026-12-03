import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import { TriedSection } from './TriedSection'

const me = { id: 1, nickname: '나', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true }
const record = (id: number, authorId: number, success: boolean) => ({
  id, author: { id: authorId, nickname: authorId === 1 ? '나' : '파란노트', profileImageUrl: null, withdrawn: false },
  success, toolId: 3, note: '보기가 5개로 나왔어요', imageUrl: null, createdAt: '2026-11-29T00:00:00Z',
})

function setup({ viewer = me as object | null, isAuthor = false, items = [record(5, 2, false), record(6, 1, true)], post = 201, upload = (): Promise<Response> | Response => new Response() } = {}) {
  const calls: string[] = []
  mockApi((url, init) => {
    const path = url.pathname.replace('/api/v1', '')
    const method = init.method ?? 'GET'
    if (method !== 'GET') calls.push(`${method} ${path} ${init.body ?? ''}`)
    if (path === '/files/presign') return Response.json({
      uploadUrl: '/upload', method: 'PUT', headers: {}, fileUrl: '/images/review.png',
    })
    if (path === '/upload') return upload()
    if (path === '/auth/me') return viewer ? Response.json(viewer) : unauthorized()
    if (path === '/notifications/unread-count') return Response.json({ count: 0 })
    if (path === '/tools') return Response.json([{ id: 3, slug: 'gemini', name: 'Gemini' }])
    if (path === '/posts/7/tried' && method === 'GET') return Response.json({ items, nextCursor: null })
    if (path === '/posts/7/tried') return post === 201 ? Response.json(record(9, 1, true), { status: 201 }) : Response.json({ code: 'X', message: '실패' }, { status: post })
    if (path.startsWith('/tried/')) return method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json(record(6, 1, false))
  })
  const routes = [{ element: <AppLayout />, children: [
    { path: '/posts/:id', element: <TriedSection postId={7} recipeTitle="영어 단어 시험" isAuthor={isAuthor} count={items.length} /> },
    { path: '/posts', element: <p>글 목록</p> },
  ] }]
  const { router } = renderRoutes(routes, '/posts/7')
  return { calls, router }
}

afterEach(() => vi.unstubAllGlobals())

describe('써봤어요', () => {
  it('기록마다 성공 여부와 도구를 보여 주고 내 기록에만 메뉴가 있다', async () => {
    setup()
    expect(await screen.findByText('안 됐어요')).toBeInTheDocument()
    expect(screen.getByText('됐어요')).toBeInTheDocument()
    expect(screen.getAllByText('Gemini')).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: '내 써봤어요 기록 더 보기' })).toHaveLength(1)
  })

  it('성공 여부를 고르지 않으면 보내지 않는다', async () => {
    const { calls } = setup()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '써봤어요 남기기' }))
    await user.click(screen.getByRole('button', { name: '남기기' }))
    expect(screen.getByText('됐는지 안 됐는지 골라 주세요')).toBeInTheDocument()
    expect(calls).toEqual([])
  })

  it('남기면 고른 값을 보내고 실패하면 입력을 남긴다', async () => {
    let status = 500
    const calls: string[] = []
    mockApi((url, init) => {
      const path = url.pathname.replace('/api/v1', '')
      if (path === '/auth/me') return Response.json(me)
      if (path === '/notifications/unread-count') return Response.json({ count: 0 })
      if (path === '/tools') return Response.json([{ id: 3, slug: 'gemini', name: 'Gemini' }])
      if (path === '/posts/7/tried' && init.method === 'GET') return Response.json({ items: [], nextCursor: null })
      if (path === '/posts/7/tried') {
        calls.push(String(init.body))
        return status === 201 ? Response.json(record(9, 1, true), { status: 201 }) : Response.json({ code: 'X', message: '실패' }, { status })
      }
    })
    renderRoutes([{ element: <AppLayout />, children: [{ path: '/posts/:id', element: <TriedSection postId={7} recipeTitle="영어 단어 시험" isAuthor={false} count={0} /> }] }], '/posts/7')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '써봤어요 남기기' }))
    await user.click(screen.getByRole('radio', { name: '잘 안 됐어요' }))
    await user.selectOptions(screen.getByRole('combobox', { name: '사용한 도구 (선택)' }), '3')
    await user.type(screen.getByRole('textbox', { name: '어디서 막혔나요 (선택)' }), '보기가 5개')
    await user.click(screen.getByRole('button', { name: '남기기' }))
    expect(await screen.findByText('보내지 못했어요. 입력한 내용은 그대로 있어요')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: '어디서 막혔나요 (선택)' })).toHaveValue('보기가 5개')
    expect(JSON.parse(calls[0])).toEqual({ success: false, toolId: 3, note: '보기가 5개' })

    status = 201
    await user.click(screen.getByRole('button', { name: '남기기' }))
    expect(await screen.findByText('써봤어요를 남겼어요. 고마워요')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '써봤어요 남기기' })).not.toBeInTheDocument()
  })

  it('입력한 채로 닫으면 한 번 묻는다', async () => {
    setup()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '써봤어요 남기기' }))
    await user.click(screen.getByRole('radio', { name: '됐어요' }))
    await user.click(screen.getByRole('button', { name: '취소' }))
    expect(screen.getByRole('heading', { name: '써봤어요 남기기를 그만둘까요?' })).toBeInTheDocument()
  })

  it('첫 이미지를 붙여넣고 계속 쓰면 업로드된 이미지를 후기에 저장한다', async () => {
    let finish!: (response: Response) => void
    const upload = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve }))
    const { calls } = setup({ upload })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '써봤어요 남기기' }))
    const file = new File(['image'], 'review.png', { type: 'image/png' })
    fireEvent.paste(screen.getByRole('textbox', { name: '한마디 (선택)' }), { clipboardData: { files: [file], items: [] } })
    await waitFor(() => expect(upload).toHaveBeenCalledOnce())
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false)
    await user.click(screen.getByRole('button', { name: '취소' }))
    expect(screen.getByText(/올리는 중인 이미지는 복구할 수 없어요/)).toBeVisible()
    const stay = screen.getByRole('button', { name: '계속 쓰기' })
    expect(stay).toHaveFocus()
    await user.click(stay)
    expect(screen.getByRole('button', { name: '남기기' })).toBeDisabled()
    finish(new Response())
    expect(await screen.findByRole('img', { name: '올린 결과 이미지' })).toHaveAttribute('src', '/images/review.png')
    await user.click(screen.getByRole('radio', { name: '됐어요' }))
    await user.click(screen.getByRole('button', { name: '남기기' }))
    await screen.findByText('써봤어요를 남겼어요. 고마워요')
    expect(calls).toContain('POST /posts/7/tried {"success":true,"imageUrl":"/images/review.png"}')
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true)
  })

  it('수정 중 첫 파일을 고른 뒤 이동하려면 확인하고 늦은 응답은 다음 후기에 남기지 않는다', async () => {
    let finish!: (response: Response) => void
    const upload = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve }))
    const { router } = setup({ upload })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '내 써봤어요 기록 더 보기' }))
    await user.click(screen.getByRole('menuitem', { name: '수정하기' }))
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true)
    await user.upload(screen.getByLabelText('결과 이미지 파일'), new File(['image'], 'review.png', { type: 'image/png' }))
    await waitFor(() => expect(upload).toHaveBeenCalledOnce())
    await act(() => router.navigate('/posts'))
    expect(screen.getByRole('button', { name: '계속 쓰기' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: '계속 쓰기' }))
    expect(screen.getByRole('textbox', { name: '한마디 (선택)' })).toHaveValue('보기가 5개로 나왔어요')
    await act(() => router.navigate('/posts'))
    await user.click(screen.getByRole('button', { name: '그만두기' }))
    expect(await screen.findByText('글 목록')).toBeVisible()
    await act(() => router.navigate('/posts/7'))
    await user.click(await screen.findByRole('button', { name: '써봤어요 남기기' }))
    await act(() => finish(new Response()))
    expect(screen.queryByRole('img', { name: '올린 결과 이미지' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '취소' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('새 한마디와 기존 한마디를 고칠 때 같은 500자 제한을 적용한다', async () => {
    const { calls } = setup({ items: [{ ...record(6, 1, true), note: '가'.repeat(501) }] })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '내 써봤어요 기록 더 보기' }))
    await user.click(screen.getByRole('menuitem', { name: '수정하기' }))
    const note = screen.getByRole('textbox', { name: '한마디 (선택)' })
    expect(note).toHaveAttribute('maxlength', '500')
    await user.click(screen.getByRole('button', { name: '저장' }))
    expect(screen.getByText('한마디는 500자까지 적을 수 있어요')).toBeVisible()
    expect(note).toHaveFocus()
    expect(calls).toHaveLength(0)
    await user.clear(note)
    await user.paste('나'.repeat(501))
    expect(note).toHaveValue('나'.repeat(500))
    await user.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() => expect(calls[0]).toContain('나'.repeat(500)))
  })

  it('내 기록을 고치고 지운다', async () => {
    const { calls } = setup()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '내 써봤어요 기록 더 보기' }))
    await user.click(screen.getByRole('menuitem', { name: '수정하기' }))
    expect(screen.getByRole('radio', { name: '됐어요' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: '잘 안 됐어요' }))
    await user.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() => expect(calls[0]).toContain('PATCH /tried/6 {"success":false,"toolId":3,"note":"보기가 5개로 나왔어요"}'))

    await user.click(screen.getByRole('button', { name: '내 써봤어요 기록 더 보기' }))
    await user.click(screen.getByRole('menuitem', { name: '삭제하기' }))
    await user.click(screen.getByRole('button', { name: '지우기' }))
    await waitFor(() => expect(calls).toContain('DELETE /tried/6 '))
  })

  it('작성자에게는 남기기 단추가 없고 방문자는 로그인 안내를 본다', async () => {
    setup({ isAuthor: true, items: [] })
    expect(await screen.findByText('아직 써본 사람이 없어요')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '써봤어요 남기기' })).not.toBeInTheDocument()
  })

  it('방문자가 남기기를 누르면 로그인 안내 창을 띄운다', async () => {
    setup({ viewer: null, items: [] })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '써봤어요 남기기' }))
    expect(await screen.findByRole('heading', { name: '써봤어요를 남기려면 로그인해 주세요' })).toBeInTheDocument()
  })
})
