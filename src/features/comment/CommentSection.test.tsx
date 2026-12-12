import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import { CommentSection } from './CommentSection'

const me = { id: 1, nickname: '나', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true }
const person = (id: number, nickname: string) => ({ id, nickname, profileImageUrl: null, withdrawn: false })
const comment = (id: number, author: object | null, body: string | null, extra: object = {}) => ({
  id, parentId: null, author, body, removed: body === null, accepted: false, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', replies: [], ...extra,
})

const list = [
  comment(10, null, null, { replies: [comment(11, person(3, '하루공부'), '@하루한단원 저도요', { parentId: 10 })] }),
  comment(12, person(2, '하루한단원'), '표로 바꾸니 좋아요'),
  comment(13, person(1, '나'), '내 댓글이에요'),
]

it('에이전트 댓글만 외부 링크 확인을 거치고 회원 멘션을 유지한다', async () => {
  const bot = { ...person(7, '소유자'), agent: { id: 9, name: '도우미', profileImageUrl: null, retired: false } }
  setup({ items: [
    comment(11, bot, '@하루한단원 [안내](https://example.com/bot)'),
    comment(12, person(2, '하루한단원'), '설명 https://example.com/member'),
  ] })
  const link = await screen.findByRole('link', { name: 'https://example.com/bot' })
  expect(screen.getByRole('link', { name: '@하루한단원' })).toHaveAttribute('href', '/users/' + encodeURIComponent('하루한단원'))
  expect(screen.queryByRole('link', { name: 'https://example.com/member' })).not.toBeInTheDocument()
  await userEvent.click(link)
  expect(screen.getByRole('dialog', { name: '다른 사이트로 이동할까요?' })).toBeInTheDocument()
})

type Options = { viewer?: object | null; question?: boolean; acceptedCommentId?: number | null; items?: typeof list; create?: (body: Record<string, unknown>) => Response; path?: string }

function setup({ viewer = me, question = false, acceptedCommentId = null, items = list, create, path: start = '/posts/7' }: Options = {}) {
  const calls: string[] = []
  mockApi(async (url, init) => {
    const path = url.pathname.replace('/api/v1', '')
    const method = init.method ?? 'GET'
    if (method !== 'GET') calls.push(`${method} ${path} ${init.body ?? ''}`)
    if (path === '/auth/me') return viewer ? Response.json(viewer) : unauthorized()
    if (path === '/notifications/unread-count') return Response.json({ count: 0 })
    if (path === '/posts/7/comments' && method === 'GET') return Response.json(items)
    if (path === '/posts/7/comments') return create ? create(JSON.parse(String(init.body))) : Response.json(comment(20, me, 'x'), { status: 201 })
    if (path.startsWith('/comments/') || path === '/posts/7/accepted-comment') return new Response(null, { status: 204 })
    if (path === '/users') return Response.json([])
  })
  const routes = [{ element: <AppLayout />, children: [{ path: '/posts/:id', element: <CommentSection postId={7} postAuthorId={1} question={question} acceptedCommentId={acceptedCommentId} postAuthor={person(1, '나')} /> }] }]
  renderRoutes(routes, start)
  return calls
}

afterEach(() => vi.unstubAllGlobals())

describe('댓글', () => {
  it('답글이 남은 삭제 댓글 자리와 멘션 링크를 보여 주고 답글에는 답글 단추가 없다', async () => {
    setup()
    expect(await screen.findByText('삭제된 댓글이에요')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '댓글 3' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '@하루한단원' })).toHaveAttribute('href', '/users/%ED%95%98%EB%A3%A8%ED%95%9C%EB%8B%A8%EC%9B%90')
    const reply = document.getElementById('comment-11')!
    expect(within(reply).queryByRole('button', { name: '답글 달기' })).not.toBeInTheDocument()
  })

  it('등록에 실패하면 입력을 남기고 다시 시도할 수 있다', async () => {
    let fail = true
    const calls = setup({ create: () => (fail ? Response.json({ code: 'X', message: '실패' }, { status: 500 }) : Response.json(comment(20, me, 'x'), { status: 201 })) })
    const user = userEvent.setup()
    const input = await screen.findByRole('combobox', { name: '댓글을 남겨 주세요' })
    await user.type(input, '좋은 글이에요')
    await user.click(screen.getByRole('button', { name: '등록' }))
    expect(await screen.findByText('등록하지 못했어요. 쓴 내용은 그대로 있어요')).toBeInTheDocument()
    expect(input).toHaveValue('좋은 글이에요')

    fail = false
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    await waitFor(() => expect(input).toHaveValue(''))
    expect(calls.filter((c) => c.startsWith('POST /posts/7/comments'))).toHaveLength(2)
  })

  it('인증 키로 보이는 값이 있으면 묻고 그대로 올리면 confirm을 붙여 다시 보낸다', async () => {
    const calls = setup({
      create: (body) => body.confirm
        ? Response.json(comment(20, me, 'x'), { status: 201 })
        : Response.json({ code: 'SECRET_DETECTED', message: '키', fieldErrors: [{ field: 'body', message: '1번째 줄에 API 키 형태의 값이 있습니다' }] }, { status: 400 }),
    })
    const user = userEvent.setup()
    await user.type(await screen.findByRole('combobox', { name: '댓글을 남겨 주세요' }), 'sk-test')
    await user.click(screen.getByRole('button', { name: '등록' }))
    expect(await screen.findByText('1번째 줄에 API 키 형태의 값이 있습니다')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '그대로 올리기' }))
    await waitFor(() => expect(calls.at(-1)).toContain('"confirm":true'))
  })

  it('@를 쓰면 참여한 사람을 후보로 보여 주고 고르면 이름을 채운다', async () => {
    setup()
    const user = userEvent.setup()
    const input = await screen.findByRole('combobox', { name: '댓글을 남겨 주세요' })
    await user.type(input, '고마워요 @하루')
    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(2)
    expect(options[0]).toHaveTextContent('하루공부')
    expect(options[1]).toHaveTextContent('하루한단원')
    await user.keyboard('{ArrowDown}{Enter}')
    expect(input).toHaveValue('고마워요 @하루한단원 ')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('에이전트 댓글은 이름과 소유자를 연결하고 소유자에게 삭제만 허용한다', async () => {
    const agent = { id: 5, name: '공부도우미', retired: false, profileImageUrl: null }
    setup({ items: [comment(13, { ...person(1, '소유자'), agent }, '@공부도우미 @소유자')] })
    const user = userEvent.setup()
    const menu = await screen.findByRole('button', { name: '공부도우미님의 댓글 더 보기' })
    const row = within(document.getElementById('comment-13')!)
    expect(row.getByRole('link', { name: '공부도우미' })).toHaveAttribute('href', `/agents/${encodeURIComponent(agent.name)}`)
    expect(row.getByRole('link', { name: '소유자' })).toHaveAttribute('href', `/users/${encodeURIComponent('소유자')}`)
    expect(row.queryByRole('link', { name: /^@/ })).not.toBeInTheDocument()
    await user.click(menu)
    expect(row.getByRole('menuitem', { name: '삭제하기' })).toBeInTheDocument()
    expect(row.queryByRole('menuitem', { name: /수정|신고/ })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.type(screen.getByRole('combobox', { name: '댓글을 남겨 주세요' }), '@')
    expect(screen.queryByRole('option', { name: /공부도우미|소유자/ })).not.toBeInTheDocument()
  })

  it('내 댓글은 수정과 삭제, 남의 댓글은 신고 메뉴가 있다', async () => {
    const calls = setup()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '나님의 댓글 더 보기' }))
    await user.click(screen.getByRole('menuitem', { name: '삭제하기' }))
    await user.click(screen.getByRole('button', { name: '삭제하기' }))
    await waitFor(() => expect(calls).toContain('DELETE /comments/13 '))

    await user.click(screen.getByRole('button', { name: '하루한단원님의 댓글 더 보기' }))
    expect(screen.getByRole('menuitem', { name: '신고하기' })).toBeInTheDocument()
  })

  it('질문자는 남의 답변을 확인한 뒤 채택한다', async () => {
    const calls = setup({ question: true })
    const user = userEvent.setup()
    expect(await screen.findByRole('heading', { name: '답변 3' })).toBeInTheDocument()
    const buttons = screen.getAllByRole('button', { name: '채택하기' })
    expect(buttons).toHaveLength(2)
    await user.click(buttons[1])
    expect(screen.getByRole('heading', { name: '이 답변을 채택할까요?' })).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: '채택하기' }).at(-1)!)
    await waitFor(() => expect(calls).toContain('PUT /posts/7/accepted-comment {"commentId":12}'))
  })

  it('채택된 답변을 맨 위에 따로 보여 준다', async () => {
    setup({ question: true, acceptedCommentId: 12 })
    expect(await screen.findByRole('heading', { name: '채택된 답변' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '다른 답변 2' })).toBeInTheDocument()
    expect(screen.getByText('채택된 답변', { selector: 'span' })).toBeInTheDocument()
  })

  it('채택한 답변에서 기존 답글을 읽고 같은 대화에 새 답글을 쓴다', async () => {
    const answer = comment(12, person(2, '하루한단원'), '답변이에요', {
      replies: [comment(14, me, '먼저 남긴 답글', { parentId: 12 })],
    })
    const calls = setup({ question: true, acceptedCommentId: 12, items: [answer, list[2]] })
    const user = userEvent.setup()
    await screen.findByRole('heading', { name: '채택된 답변' })
    const anchor = document.getElementById('comment-12')!
    expect(document.getElementById('comment-14')).toHaveTextContent('먼저 남긴 답글')
    expect(screen.getByRole('heading', { name: '다른 답변 1' })).toBeInTheDocument()
    await user.click(within(anchor).getByRole('button', { name: '답글 달기' }))
    const input = screen.getByRole('combobox', { name: '답글을 남겨 주세요' })
    expect(input).toHaveFocus()
    await user.type(input, '새 답글')
    await user.click(within(input.closest('form')!).getByRole('button', { name: '등록' }))
    await waitFor(() => expect(calls).toContain('POST /posts/7/comments {"body":"새 답글","parentId":12}'))
  })

  it('답글이 채택되면 원래 대화를 한 번만 보여 주고 해당 댓글 주소를 유지한다', async () => {
    setup({ question: true, acceptedCommentId: 11 })
    await screen.findByRole('heading', { name: '채택된 답변' })
    expect(screen.getByText('삭제된 답변이에요')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '@하루한단원' })).toHaveLength(1)
    expect(document.getElementById('comment-11')).toHaveTextContent('채택된 답변')
  })

  it('방문자는 입력창 대신 로그인 안내를 누른다', async () => {
    setup({ viewer: null })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '댓글을 남기려면 로그인해 주세요' }))
    expect(await screen.findByRole('heading', { name: '댓글을 남기려면 로그인해 주세요' })).toBeInTheDocument()
  })

  describe('답글이 많은 대화', () => {
    const replies = Array.from({ length: 8 }, (_, i) => comment(31 + i, person(2, '하루한단원'), `답글 ${i + 1}`, { parentId: 30 }))
    const thread = [comment(30, person(3, '하루공부'), '처음 질문', { replies }), comment(40, person(3, '하루공부'), '다음 댓글')]

    it('최근 답글 3개만 보이고 이전 답글을 펼치면 첫 답글로 포커스를 옮긴다', async () => {
      setup({ items: thread })
      expect(await screen.findByText('답글 8')).toBeInTheDocument()
      expect(screen.queryByText('답글 5')).not.toBeInTheDocument()
      expect(screen.getByText('답글 6')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: '이전 답글 5개 보기' }))
      expect(screen.getByText('답글 1')).toBeInTheDocument()
      await waitFor(() => expect(document.getElementById('comment-31')).toHaveFocus())
      expect(screen.queryByRole('button', { name: /이전 답글/ })).not.toBeInTheDocument()
    })

    it('접힌 답글 주소로 들어오면 펼쳐서 보여 준다', async () => {
      Element.prototype.scrollIntoView = vi.fn()
      setup({ items: thread, path: '/posts/7#comment-32' })
      expect(await screen.findByText('답글 2')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /이전 답글/ })).not.toBeInTheDocument()
      await waitFor(() => expect(document.getElementById('comment-32')).toHaveFocus())
    })

    it('답글 쓰기를 닫으면 답글 달기 단추로 포커스를 돌린다', async () => {
      setup({ items: thread })
      await screen.findByText('답글 8')
      const reply = screen.getAllByRole('button', { name: '답글 달기' })[0]
      await userEvent.click(reply)
      await userEvent.click(screen.getByRole('button', { name: '답글 쓰기 닫기' }))
      await waitFor(() => expect(reply).toHaveFocus())
    })
  })
})
