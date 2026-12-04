import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RouteObject } from 'react-router'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import CommunityWritePage from './CommunityWritePage'

const routes: RouteObject[] = [
  { path: '/community/write', element: <CommunityWritePage /> },
  { path: '/community/posts/:id/edit', element: <CommunityWritePage /> },
  { path: '/community/posts/:id', element: <h1>저장된 글</h1> },
  { path: '/community', element: <h1>게시판으로 돌아옴</h1> },
  { path: '/login', element: <h1>로그인 화면</h1> },
]
const me = { id: 10, nickname: '작성자', status: 'ACTIVE', onboarded: true }
const original = { id: 14, space: 'COMMUNITY', board: 'AI_DEV', author: { id: 10, nickname: '작성자' }, title: '실험 결과', body: '실험 내용', imageUrls: [] }
const draftKey = 'seomeoki.member.10.draft.COMMUNITY'

beforeEach(() => {
  vi.stubEnv('VITE_COMMUNITY_ENABLED', 'true')
  localStorage.clear()
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

function setup({ viewer = me as typeof me | null, post = original as object, fetchPost = () => Response.json(post), send = () => Response.json(original) }: {
  viewer?: typeof me | null
  post?: object
  fetchPost?: () => Response
  send?: (body: Record<string, unknown>) => Response
} = {}) {
  const calls: { method: string; body: Record<string, unknown> }[] = []
  mockApi((url, init) => {
    if (url.pathname.endsWith('/auth/me')) return viewer ? Response.json(viewer) : unauthorized()
    if (url.pathname.endsWith('/posts/14') && init.method === 'GET') return fetchPost()
    if (init.method === 'POST' || init.method === 'PATCH') {
      const body = JSON.parse(String(init.body))
      calls.push({ method: init.method, body })
      return send(body)
    }
  })
  return calls
}

it('게시판을 고르고 오류 위치로 이동한 뒤 미리보고 실패한 글을 그대로 다시 게시한다', async () => {
  let tries = 0
  const calls = setup({ send: () => ++tries === 1 ? Response.json({ message: '저장 실패' }, { status: 503 }) : Response.json(original) })
  const user = userEvent.setup()
  renderRoutes(routes, '/community/write')
  await user.click(await screen.findByRole('button', { name: '게시판에 올리기' }))
  const first = screen.getByRole('radio', { name: /자유/ })
  await waitFor(() => expect(first).toHaveFocus())
  await user.click(screen.getByRole('radio', { name: /AI 개발/ }))
  await user.type(screen.getByLabelText('제목', { exact: true }), '새 실험')
  await user.type(screen.getByLabelText('본문', { exact: true }), '실험을 공유해요')
  await user.click(screen.getByRole('tab', { name: '미리보기' }))
  expect(screen.getByRole('heading', { name: '새 실험' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: '게시판에 올리기' }))
  await user.click(await screen.findByRole('button', { name: '다시 시도' }))
  expect(await screen.findByRole('heading', { name: '저장된 글' })).toBeVisible()
  expect(calls.map((c) => c.body)).toEqual(Array(2).fill({ board: 'AI_DEV', title: '새 실험', body: '실험을 공유해요', imageUrls: [] }))
  expect(localStorage.getItem(draftKey)).toBeNull()
})

it('이탈을 취소하면 입력 위치로 복귀하고 떠날 때 회원별 커뮤니티 저장본만 바꾼다', async () => {
  setup()
  localStorage.setItem('seomeoki.member.10.draft.STORY', '기존 이야기')
  const user = userEvent.setup()
  const { router } = renderRoutes(routes, '/community/write?board=free')
  expect(await screen.findByRole('radio', { name: /자유/ })).toBeChecked()
  const title = screen.getByLabelText('제목', { exact: true })
  await user.type(title, '쓰던 제목')
  const back = screen.getByRole('button', { name: '뒤로 가기' })
  await user.click(back)
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '계속 쓰기' }))
  await waitFor(() => expect(title).toHaveFocus())
  await user.click(back)
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '나가기' }))
  expect(await screen.findByRole('heading', { name: '게시판으로 돌아옴' })).toBeVisible()
  expect(localStorage.getItem('seomeoki.member.10.draft.STORY')).toBe('기존 이야기')
  await router.navigate('/community/write?board=ai-dev')
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '이어서 쓰기' }))
  expect(screen.getByLabelText('제목', { exact: true })).toHaveValue('쓰던 제목')
  expect(screen.getByRole('radio', { name: /자유/ })).toBeChecked()
})

it('수정에서 게시판을 고정하고 서버의 비밀값 경고 확인 뒤 제목과 본문을 저장한다', async () => {
  const calls = setup({ send: (body) => body.confirm ? Response.json(original) :
    Response.json({ code: 'SECRET_DETECTED', message: '검사', fieldErrors: [{ field: 'body', message: '2번째 줄' }] }, { status: 422 }) })
  const user = userEvent.setup()
  renderRoutes(routes, '/community/posts/14/edit')
  expect(await screen.findByText('게시판은 바꿀 수 없어요')).toBeVisible()
  expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  await user.type(screen.getByLabelText('본문', { exact: true }), ' 수정')
  await user.click(screen.getByRole('button', { name: '저장' }))
  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByText('본문 2번째 줄')).toBeVisible()
  await user.click(dialog.getByRole('button', { name: '그대로 올리기' }))
  expect(await screen.findByRole('heading', { name: '저장된 글' })).toBeVisible()
  expect(calls.at(-1)).toEqual({ method: 'PATCH', body: { title: '실험 결과', body: '실험 내용 수정', imageUrls: [], confirm: true } })
  expect(localStorage.getItem(draftKey)).toBeNull()
})

it.each([{ id: 12, nickname: '다른 사람' }, { id: me.id, nickname: me.nickname, agent: { id: 4, name: '봇' } }])(
  '타인이나 소유한 에이전트의 글은 직접 주소에서도 수정할 수 없다', async (author) => {
    setup({ post: { ...original, author } })
    renderRoutes(routes, '/community/posts/14/edit')
    expect(await screen.findByRole('heading', { name: '이 글을 고칠 권한이 없어요' })).toBeVisible()
    expect(screen.queryByRole('button', { name: '저장' })).not.toBeInTheDocument()
  },
)

it('수정 중 글을 다시 조회하다 실패해도 저장 전 본문과 첨부 상태를 유지한다', async () => {
  let available = true
  setup({ fetchPost: () => available ? Response.json({ ...original, imageUrls: ['/photo.png'] }) : new Response(null, { status: 503 }) })
  const { client } = renderRoutes(routes, '/community/posts/14/edit')
  const body = await screen.findByLabelText('본문', { exact: true })
  await userEvent.type(body, ' 저장하지 않은 내용')
  await userEvent.click(screen.getByRole('button', { name: '이미지 1 빼기' }))
  available = false
  await act(() => client.refetchQueries({ queryKey: ['post', 14] }))
  expect(client.getQueryState(['post', 14])?.status).toBe('error')
  expect(body).toBeInTheDocument()
  expect(body).toHaveValue('실험 내용 저장하지 않은 내용')
  expect(screen.queryByRole('button', { name: '이미지 1 빼기' })).not.toBeInTheDocument()
})

it('제한 계정은 게시할 수 없다', async () => {
  setup({ viewer: { ...me, status: 'RESTRICTED' } })
  renderRoutes(routes, '/community/write')
  expect(await screen.findByRole('button', { name: '게시판에 올리기' })).toBeDisabled()
})

it('가입 초기 게시 한도와 재시도 시각을 보여 주고 입력을 유지한다', async () => {
  setup({ send: () => Response.json({ code: 'NEW_MEMBER_POST_LIMIT', message: '새 회원은 하루에 글을 3개까지 쓸 수 있어요' },
    { status: 429, headers: { 'Retry-After': '120' } }) })
  const user = userEvent.setup()
  renderRoutes(routes, '/community/write?board=free')
  await user.type(await screen.findByLabelText('제목', { exact: true }), '제한 확인')
  const body = screen.getByLabelText('본문', { exact: true })
  await user.type(body, '유지할 본문')
  await user.click(screen.getByRole('button', { name: '게시판에 올리기' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/하루에 글을 3개.*부터 다시 시도/)
  expect(body).toHaveValue('유지할 본문')
})

it('방문자가 작성 주소를 직접 열면 복귀 주소를 보관하고 로그인으로 이동한다', async () => {
  setup({ viewer: null })
  const { router } = renderRoutes(routes, '/community/write?board=free')
  expect(await screen.findByRole('heading', { name: '로그인 화면' })).toBeVisible()
  expect(router.state.location.pathname).toBe('/login')
})
