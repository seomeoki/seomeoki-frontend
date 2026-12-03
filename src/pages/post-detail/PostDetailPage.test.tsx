import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import PostDetailPage from './PostDetailPage'

const me = { id: 1, nickname: '나', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true }
const author = { id: 2, nickname: '퀴즈만드는민서', profileImageUrl: null, withdrawn: false }

const recipe = {
  summary: '단원 이름만 바꿔 넣으면 돼요', difficulty: 'BEGINNER', devStage: null, prerequisites: '교과서 목차', prompt: '{{과목}}의 {{단원}} 문제를 만들어 줘',
  steps: ['{{과목}} 틀린 문제만 다시'], resultText: '3번 비교급', resultLink: null, troubleshooting: '보기가 5개면 다시 말해요',
  verifiedAt: '2026-11-28T00:00:00Z', staleStatus: 'NORMAL', hasRiskyCommand: false, tried: { successCount: 23, failCount: 4, lastSuccessAt: '2026-11-30T00:00:00Z' },
}

const post = (extra: object = {}) => ({
  id: 7, type: 'RECIPE', title: '영어 단어 시험 문제 만들기', body: '', topicId: 1, tools: [{ id: 3, slug: 'chatgpt', name: 'ChatGPT', modelName: null }],
  author, tags: ['영어'], imageUrls: [], usedRecipe: null, recipe, acceptedCommentId: null, likeCount: 12, commentCount: 0, saveCount: 1,
  pinned: false, createdAt: '2026-11-28T00:00:00Z', updatedAt: '2026-11-28T00:00:00Z', viewer: null, ...extra,
})

const routes = [{ element: <AppLayout />, children: [{ path: '/posts/:id', element: <PostDetailPage /> }, { path: '/wiki/:slug', element: <h1>문서 본문</h1> }, { path: '/', element: <p>홈 화면</p> }] }]

function setup({ viewer = null as object | null, detail = post() as object, status = 200, like = 204, wiki = () => Response.json([]) } = {}) {
  const calls: string[] = []
  mockApi((url, init) => {
    const path = url.pathname.replace('/api/v1', '')
    if (init.method && init.method !== 'GET') calls.push(`${init.method} ${path}`)
    if (path === '/auth/me') return viewer ? Response.json(viewer) : unauthorized()
    if (path === '/notifications/unread-count') return Response.json({ count: 0 })
    if (path === '/topics') return Response.json([{ id: 1, slug: 'study', name: '공부' }])
    if (path === '/posts/7/wiki') return wiki()
    if (path.startsWith('/users/')) return Response.json({ following: false })
    if (path === '/posts/7' && (!init.method || init.method === 'GET')) {
      return status === 200 ? Response.json(detail) : Response.json({ code: 'X', message: '실패' }, { status })
    }
    if (path === '/posts/7' && init.method === 'DELETE') return new Response(null, { status: 204 })
    if (path === '/posts/7/like') return like === 204 ? new Response(null, { status: 204 }) : Response.json({ code: 'X', message: '실패' }, { status: like })
    if (path === '/posts/7/copy') return new Response(null, { status: 204 })
    if (path === '/posts/7/verify' && init.method === 'POST') {
      return Response.json({ ...recipe, verifiedAt: '2026-12-02T12:00:00Z' })
    }
  })
  return calls
}

afterEach(() => vi.unstubAllGlobals())

describe('레시피 상세', () => {
  it('신규 회원의 외부 결과 링크는 취소할 수 있고 확인한 뒤 한 번 열린다', async () => {
    const link = 'https://example.com/result'
    const open = vi.fn()
    vi.stubGlobal('open', open)
    setup({ detail: post({ authorNewMember: true, recipe: { ...recipe, resultLink: link } }) })
    renderRoutes(routes, '/posts/7')
    const result = await screen.findByRole('link', { name: link })
    expect(result).not.toHaveAttribute('href')
    await userEvent.click(result)
    await userEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(open).not.toHaveBeenCalled()
    await userEvent.click(result)
    await userEvent.click(screen.getByRole('button', { name: '이동하기' }))
    expect(open).toHaveBeenCalledExactlyOnceWith(link, '_blank', 'noopener,noreferrer')
  })

  it('신규 회원이 같은 사이트의 결과를 연결하면 바로 이동할 수 있다', async () => {
    const link = new URL('/wiki/result', window.location.href).href
    setup({ detail: post({ authorNewMember: true, recipe: { ...recipe, resultLink: link } }) })
    renderRoutes(routes, '/posts/7')
    expect(await screen.findByRole('link', { name: link })).toHaveAttribute('href', link)
  })

  it.each(['NORMAL', 'NEEDS_RECHECK'])('작성자가 %s 레시피를 다시 확인하면 서버의 날짜를 표시한다', async (staleStatus) => {
    const calls = setup({ viewer: { ...me, id: author.id }, detail: post({ recipe: { ...recipe, staleStatus } }) })
    renderRoutes(routes, '/posts/7')
    const verify = await screen.findByRole('button', { name: '지금도 되는지 확인했어요' })
    expect(screen.getByText(/11월 28일에 확인함/)).toBeVisible()
    await userEvent.click(verify)
    expect(await screen.findByText(/12월 2일에 확인함/)).toBeVisible()
    expect(calls).toContain('POST /posts/7/verify')
    expect(screen.queryByText('다시 확인이 필요한 레시피예요')).not.toBeInTheDocument()
  })

  it('빈칸을 채운 값으로 복사하고 비운 빈칸 수를 알린다', async () => {
    const calls = setup()
    const user = userEvent.setup()
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    renderRoutes(routes, '/posts/7')

    expect(await screen.findByRole('heading', { name: '영어 단어 시험 문제 만들기' })).toBeInTheDocument()
    expect(screen.getByText('됐어요 23')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '지금도 되는지 확인했어요' })).not.toBeInTheDocument()
    expect(screen.getByText('빈칸 2개를 채워 주세요')).toBeInTheDocument()

    await user.type(screen.getAllByPlaceholderText('여기에 적어 주세요')[0], '영어')
    await user.click(screen.getByRole('button', { name: '프롬프트 복사' }))
    expect(write).toHaveBeenCalledWith('영어의 {{단원}} 문제를 만들어 줘')
    expect(await screen.findByText('빈칸 1개를 비운 채로 복사했어요')).toBeInTheDocument()
    await waitFor(() => expect(calls).toContain('POST /posts/7/copy'))

    await user.click(screen.getByRole('button', { name: '1단계 프롬프트 복사' }))
    expect(write).toHaveBeenLastCalledWith('영어 틀린 문제만 다시')
  })

  it('실행 전 확인을 읽기 전에는 복사 단추가 잠긴다', async () => {
    setup({ detail: post({ recipe: { ...recipe, hasRiskyCommand: true } }) })
    const user = userEvent.setup()
    renderRoutes(routes, '/posts/7')

    const copy = await screen.findByRole('button', { name: '프롬프트 복사' })
    expect(copy).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: '명령과 주의 사항을 읽어 봤어요' }))
    expect(copy).toBeEnabled()
  })

  it('방문자가 좋아요를 누르면 로그인 안내 창을 띄운다', async () => {
    const calls = setup()
    const user = userEvent.setup()
    renderRoutes(routes, '/posts/7')

    await user.click(await screen.findByRole('button', { name: '좋아요 12' }))
    expect(await screen.findByRole('heading', { name: '좋아요를 누르려면 로그인해 주세요' })).toBeInTheDocument()
    expect(calls).toEqual([])
  })

  it('좋아요가 실패하면 수를 되돌리고 알린다', async () => {
    setup({ viewer: me, detail: post({ viewer: { liked: false, saved: false } }), like: 500 })
    const user = userEvent.setup()
    renderRoutes(routes, '/posts/7')

    await user.click(await screen.findByRole('button', { name: '좋아요 12' }))
    expect(await screen.findByText('좋아요를 반영하지 못했어요. 잠시 뒤 다시 시도해 주세요')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '좋아요 12' })).toHaveAttribute('aria-pressed', 'false')
  })
})

describe('글 상세', () => {
  it('에이전트 글의 소유자는 수정이나 팔로우 없이 삭제 메뉴를 사용한다', async () => {
    const agent = { id: 9, name: '연구봇', profileImageUrl: null, retired: false }
    setup({ viewer: me, detail: post({ type: 'STORY', recipe: null, author: { ...author, id: me.id, agent } }) })
    renderRoutes(routes, '/posts/7')
    expect(await screen.findByRole('link', { name: agent.name })).toHaveAttribute('href', `/agents/${encodeURIComponent(agent.name)}`)
    expect(screen.queryByRole('button', { name: /팔로우/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '더 보기' }))
    expect(screen.getByRole('menuitem', { name: '삭제하기' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /수정|신고/ })).not.toBeInTheDocument()
  })

  it('위키 문서에서 뒤로 돌아오면 선택했던 문서 링크로 포커스를 돌린다', async () => {
    setup({ wiki: () => Response.json([{ id: 11, slug: '문서', title: '연결된 문서', kind: 'TERM', revisionNo: 1, updatedAt: '2026-12-01T00:00:00Z' }]) })
    const { router } = renderRoutes(routes, '/posts/7')
    const link = await screen.findByRole('link', { name: '연결된 문서' })
    link.focus()
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('heading', { name: '문서 본문' })).toBeInTheDocument()
    await act(() => router.navigate(-1))
    await waitFor(() => expect(screen.getByRole('link', { name: '연결된 문서' })).toHaveFocus())
    await act(() => router.navigate(1))
    expect(await screen.findByRole('heading', { name: '문서 본문' })).toBeInTheDocument()
    await act(() => router.navigate(-1))
    await waitFor(() => expect(screen.getByRole('link', { name: '연결된 문서' })).toHaveFocus())
  })

  it('근거 글의 위키 조회가 실패해도 본문을 읽고 같은 화면에서 다시 불러온다', async () => {
    const wiki = vi.fn()
      .mockReturnValueOnce(Response.json({ code: 'TEMPORARY', message: '일시 오류' }, { status: 503 }))
      .mockReturnValueOnce(Response.json([{ id: 11, slug: '프롬프트-빈칸', title: '프롬프트 빈칸 쓰는 법', kind: 'FEATURE', revisionNo: 1, updatedAt: '2026-12-01T00:00:00Z' }]))
    setup({ wiki })
    renderRoutes(routes, '/posts/7')
    const section = within(await screen.findByRole('region', { name: '관련 위키 문서' }))
    expect(await section.findByRole('alert')).toHaveTextContent('관련 위키 문서를 불러오지 못했어요')
    expect(screen.getByRole('heading', { name: '영어 단어 시험 문제 만들기' })).toBeInTheDocument()
    await userEvent.click(section.getByRole('button', { name: '다시 시도' }))
    expect(await section.findByRole('link', { name: '프롬프트 빈칸 쓰는 법' })).toHaveAttribute('href', `/wiki/${encodeURIComponent('프롬프트-빈칸')}`)
    expect(wiki).toHaveBeenCalledTimes(2)
  })

  it('근거로 연결되지 않은 일반 글은 빈 상태와 위키로 이동하는 링크를 표시한다', async () => {
    setup({ detail: post({ type: 'STORY', title: '일반 이야기', body: '글 내용', recipe: null }) })
    renderRoutes(routes, '/posts/7')
    expect(await screen.findByText('아직 이 글과 이어진 위키 문서가 없어요.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '위키에서 찾아보기' })).toHaveAttribute('href', '/wiki')
  })

  it('작성자는 더 보기에서 글을 삭제하고 홈으로 간다', async () => {
    const calls = setup({ viewer: { ...me, id: 2 }, detail: post({ type: 'STORY', recipe: null, body: '본문이에요' }) })
    const user = userEvent.setup()
    renderRoutes(routes, '/posts/7')

    await user.click(await screen.findByRole('button', { name: '더 보기' }))
    expect(screen.queryByRole('menuitem', { name: '신고하기' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: '삭제하기' }))
    expect(screen.getByRole('heading', { name: '글을 삭제할까요?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '삭제하기' }))
    expect(await screen.findByText('홈 화면')).toBeInTheDocument()
    expect(calls).toContain('DELETE /posts/7')
  })

  it('결과물은 원본 레시피가 삭제됐음을 알린다', async () => {
    setup({ detail: post({ type: 'RESULT', recipe: null, body: '결과예요', usedRecipe: { id: 3, title: null, deleted: true } }) })
    renderRoutes(routes, '/posts/7')
    expect(await screen.findByText('사용한 레시피의 원본이 삭제됐어요')).toBeInTheDocument()
  })

  it('채택된 질문은 위키에 정리하기 안내를 보여 준다', async () => {
    setup({ detail: post({ type: 'QUESTION', recipe: null, body: '질문이에요', acceptedCommentId: 5 }) })
    renderRoutes(routes, '/posts/7')
    expect(await screen.findByText('해결됨')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '위키에 정리하기' })).toHaveAttribute('href', '/wiki/new')
  })

  it.each([
    [410, '삭제된 글이에요'],
    [403, '운영 정책에 따라 숨겨진 글이에요'],
    [404, '찾을 수 없는 페이지예요'],
  ])('%i 응답이면 알맞은 안내를 보여 준다', async (status, text) => {
    setup({ status })
    renderRoutes(routes, '/posts/7')
    expect(await screen.findByRole('heading', { name: text })).toBeInTheDocument()
  })

  it('불러오지 못하면 다시 시도할 수 있다', async () => {
    setup({ status: 500 })
    renderRoutes(routes, '/posts/7')
    expect(await screen.findByText('글을 불러오지 못했어요')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
  })
})
