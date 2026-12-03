import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import AdminPage from './AdminPage'

const me = (extra: object = {}) => ({ id: 1, nickname: '운영자', bio: null, profileImageUrl: null, role: 'ADMIN', status: 'ACTIVE', onboarded: true, ...extra })
const author = { id: 2, nickname: '하루코딩', profileImageUrl: null, withdrawn: false }
const report = (id: number, extra: object = {}) => ({
  id, targetType: 'POST', targetId: 10 + id, targetTitle: `신고된 글 ${id}`, targetSlug: null, reason: 'AD', urgent: false, detail: null,
  reporterId: 3, reporterNickname: '신고자', status: 'PENDING', action: null, actionReason: null, handledAt: null, createdAt: '2026-12-02T05:00:00Z', ...extra,
})
const post = (id: number, pinned: boolean) => ({ id, type: 'STORY', title: `글 ${id}`, excerpt: '', topicId: null, author, tags: [], thumbnailUrl: null, answered: false, likeCount: 0, commentCount: 0, saveCount: 0, createdAt: '2026-12-02T05:00:00Z', pinned })

type Handler = (path: string, init: RequestInit, url: URL) => Response | undefined
function setup({ user = me() as object | null, extra = (() => undefined) as Handler } = {}) {
  const sent: { path: string; method?: string; body: unknown }[] = []
  mockApi((url, init) => {
    const path = decodeURIComponent(url.pathname.replace('/api/v1', ''))
    if (init.method && init.method !== 'GET') sent.push({ path, method: init.method, body: init.body ? JSON.parse(String(init.body)) : undefined })
    const custom = extra(path, init, url)
    if (custom) return custom
    if (path === '/auth/me') return user ? Response.json(user) : unauthorized()
    if (path === '/admin/reports') {
      const status = url.searchParams.get('status')
      return Response.json({ items: status === 'PENDING' ? [report(1, { reason: 'PRIVACY', urgent: true }), report(2, { targetType: 'WIKI', targetSlug: '토큰', targetTitle: '토큰' })] : [report(3, { status: 'RESOLVED', action: 'HIDE', actionReason: '광고' })], nextCursor: null })
    }
    if (path === '/admin/posts/hidden' || path === '/admin/users/restricted') return Response.json({ items: [], nextCursor: null })
    if (/^\/admin\/(reports|posts|users|wiki)\//.test(path)) return new Response(null, { status: 204 })
  })
  return sent
}

const routes = [{ element: <AppLayout />, children: [{ path: '/admin', element: <AdminPage /> }, { path: '/admin/agents', element: <AdminPage /> }] }]

beforeEach(() => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1024'), addEventListener() {}, removeEventListener() {} })))
afterEach(() => vi.unstubAllGlobals())

describe('운영 접근', () => {
  it('운영자가 아니면 권한이 없다고 알리고 방문자는 로그인을 안내한다', async () => {
    setup({ user: me({ role: 'MEMBER' }) })
    renderRoutes(routes, '/admin')
    expect(await screen.findByRole('heading', { name: '운영자만 볼 수 있는 화면이에요' })).toBeInTheDocument()
    vi.unstubAllGlobals()
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    setup({ user: null })
    renderRoutes(routes, '/admin')
    expect(await screen.findByText('운영자로 로그인해 주세요')).toBeInTheDocument()
  })

  it('운영자 인증 조회가 실패하면 로그인 대신 재시도로 권한을 확인한다', async () => {
    let available = false
    setup({ extra: (path) => path === '/auth/me' && !available ? new Response(null, { status: 503 }) : undefined })
    renderRoutes(routes, '/admin')
    expect(await screen.findByRole('heading', { name: '로그인 상태를 확인하지 못했어요' })).toBeInTheDocument()
    expect(screen.queryByText('운영자로 로그인해 주세요')).not.toBeInTheDocument()
    available = true
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByRole('navigation', { name: '운영 메뉴' })).toBeInTheDocument()
  })

  it('좁은 화면에서는 넓은 화면에서 열어 달라고 안내한다', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    setup()
    renderRoutes(routes, '/admin')
    expect(await screen.findByRole('heading', { name: '넓은 화면에서 열어 주세요' })).toBeInTheDocument()
  })
})

describe('신고 처리', () => {
  it('조치는 대상에 맞는 것만 보이고 숨김은 사유와 한 번 더 확인을 받는다', async () => {
    const sent = setup()
    renderRoutes(routes, '/admin')
    await userEvent.click(await screen.findByRole('button', { name: '토큰 처리하기' }))
    let dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByLabelText('숨김')).not.toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: '취소' }))

    await userEvent.click(screen.getByRole('button', { name: '신고된 글 1 처리하기' }))
    dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByLabelText('숨김'))
    await userEvent.click(within(dialog).getByRole('button', { name: '숨기기' }))
    expect(await within(dialog).findByText('조치 사유를 적어야 처리할 수 있어요')).toBeInTheDocument()
    await userEvent.type(within(dialog).getByRole('textbox'), '개인정보가 보여요')
    await userEvent.click(within(dialog).getByRole('button', { name: '숨기기' }))
    expect(await screen.findByText('이 내용을 숨길까요?')).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: '숨기기' }).at(-1)!)
    await waitFor(() => expect(sent).toContainEqual({ path: '/admin/reports/1', method: 'PATCH', body: { action: 'HIDE', actionReason: '개인정보가 보여요' } }))
  })

  it.each(['/posts/8#comment-21', '/wiki/example#comment-21'])('댓글 원문 %s를 열 수 있고 숨김 처리 후 조회를 갱신한다', async (targetPath) => {
    const comment = report(5, { targetType: 'COMMENT', targetId: 21, targetTitle: '신고된 댓글', targetPath })
    setup({ extra: (path) => path === '/admin/reports' ? Response.json({ items: [comment], nextCursor: null }) : undefined })
    const { client } = renderRoutes(routes, '/admin')
    const commentKey = ['comments', targetPath.includes('/wiki/') ? 'example' : 8]
    client.setQueryData(commentKey, [])
    expect(await screen.findByRole('link', { name: '신고된 댓글' })).toHaveAttribute('href', targetPath)
    await userEvent.click(screen.getByRole('button', { name: '신고된 댓글 처리하기' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('link', { name: '원문을 새 탭에서 보기' })).toHaveAttribute('href', targetPath)
    await userEvent.click(within(dialog).getByLabelText('숨김'))
    await userEvent.type(within(dialog).getByLabelText('조치 사유'), '운영 확인')
    await userEvent.click(within(dialog).getByRole('button', { name: '숨기기' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: '이 내용을 숨길까요?' })).getByRole('button', { name: '숨기기' }))
    await waitFor(() => expect(client.getQueryState(commentKey)?.isInvalidated).toBe(true))
  })

  it('이미 처리된 신고면 알리고 목록을 다시 불러온다', async () => {
    setup({ extra: (path, init) => (path === '/admin/reports/1' && init.method === 'PATCH' ? Response.json({ code: 'REPORT_ALREADY_HANDLED', message: '이미' }, { status: 409 }) : undefined) })
    renderRoutes(routes, '/admin')
    await userEvent.click(await screen.findByRole('button', { name: '신고된 글 1 처리하기' }))
    await userEvent.click(screen.getByLabelText('문제없음'))
    await userEvent.click(screen.getByRole('button', { name: '문제없음으로 닫기' }))
    expect(await screen.findByText(/다른 운영자가 이미 처리한 신고예요/)).toBeInTheDocument()
  })
})

describe('글 고정', () => {
  it('3개를 고정했으면 더 고정하지 못하게 막고 고정 풀기는 확인한다', async () => {
    const sent = setup({ extra: (path) => (path === '/posts' ? Response.json({ items: [post(1, true), post(2, true), post(3, true), post(4, false)], nextCursor: null }) : undefined) })
    renderRoutes(routes, '/admin?tab=pins')
    expect(await screen.findByText(/이미 3개를 고정했어요/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '고정하기' })).toBeDisabled()
    await userEvent.click(screen.getAllByRole('button', { name: '고정 풀기' })[0])
    await screen.findByText('고정을 풀까요?')
    await userEvent.click(screen.getAllByRole('button', { name: '고정 풀기' }).at(-1)!)
    await waitFor(() => expect(sent).toContainEqual({ path: '/admin/posts/1', method: 'PATCH', body: { pinned: false } }))
  })

  it('서버가 고정 개수를 넘었다고 하면 안내한다', async () => {
    setup({ extra: (path, init) => (path === '/posts' ? Response.json({ items: [post(1, true)], nextCursor: null }) : path === '/admin/posts/9' && init.method === 'PATCH' ? Response.json({ code: 'PIN_LIMIT_EXCEEDED', message: '초과' }, { status: 400 }) : undefined) })
    renderRoutes(routes, '/admin?tab=pins')
    await userEvent.type(await screen.findByLabelText('고정할 글 번호'), '9')
    await userEvent.click(screen.getByRole('button', { name: '고정하기' }))
    expect(await screen.findByText('고정 글은 3개까지예요. 하나를 풀고 다시 고정해 주세요')).toBeInTheDocument()
  })
})

describe('계정 제한과 분류 관리', () => {
  it('다른 운영자가 바꾼 순서는 그대로 두고 직접 수정한 이름만 저장한다', async () => {
    let item = { id: 5, name: '원래 이름', slug: 'sample', sortOrder: 2, active: true }
    const sent = setup({ extra: (path, init) => {
      if (path === '/admin/topics') return Response.json([item])
      if (path === '/admin/topics/5' && init.method === 'PATCH') {
        item = { ...item, ...JSON.parse(String(init.body)) }
        return Response.json(item)
      }
    } })
    const { client } = renderRoutes(routes, '/admin?tab=taxonomy')
    const input = await screen.findByRole('textbox', { name: '원래 이름 이름' })
    const row = within(screen.getByRole('row', { name: /sample/ }))
    await userEvent.clear(input)
    await userEvent.type(input, '편집 이름')
    item = { ...item, sortOrder: 9 }
    await client.invalidateQueries({ queryKey: ['admin', 'topics'] })
    await waitFor(() => expect(row.getByRole('textbox', { name: '원래 이름 순서' })).toHaveValue('9'))
    expect(input).toHaveValue('편집 이름')
    await userEvent.click(row.getByRole('button', { name: '저장' }))
    expect(sent).toContainEqual({ path: '/admin/topics/5', method: 'PATCH', body: { name: '편집 이름' } })
    await waitFor(() => expect(row.getByRole('button', { name: '저장' })).toBeDisabled())
    item = { ...item, name: '서버 이름' }
    await client.invalidateQueries({ queryKey: ['admin', 'topics'] })
    await waitFor(() => expect(row.getByRole('textbox', { name: '서버 이름 이름' })).toHaveValue('서버 이름'))
  })

  it('운영자 계정 제한은 서버 오류를 알린다', async () => {
    setup({ extra: (path, init) => (path === '/users/관리자' ? Response.json({ id: 1, nickname: '관리자', createdAt: '2026-11-01T00:00:00Z', topics: [], tools: [] }) : path === '/admin/users/1' && init.method === 'PATCH' ? Response.json({ code: 'CANNOT_RESTRICT_ADMIN', message: '불가' }, { status: 400 }) : undefined) })
    renderRoutes(routes, '/admin?tab=users')
    await userEvent.type(await screen.findByLabelText('닉네임'), '관리자')
    await userEvent.click(screen.getByRole('button', { name: '회원 찾기' }))
    await userEvent.click(await screen.findByRole('button', { name: '계정 제한하기' }))
    expect(screen.getByText('제한 사유를 적어 주세요')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('제한 사유'), '검증')
    await userEvent.click(screen.getByRole('button', { name: '계정 제한하기' }))
    await userEvent.click(await screen.findByRole('button', { name: '제한하기' }))
    expect(await screen.findByText('운영자 계정은 제한할 수 없어요')).toBeInTheDocument()
  })

  it('도구 추가 요청의 다음 쪽만 실패해도 앞선 목록을 남기고 다시 불러온다', async () => {
    let failedOnce = false
    const first = { id: 7, name: 'Gemma', requesterNickname: '하루코딩', createdAt: '2026-12-02T05:00:00Z' }
    setup({ extra: (path, _init, url) => {
      if (path === '/admin/tools') return Response.json([])
      if (path !== '/admin/tool-requests') return
      if (!url.searchParams.has('cursor')) return Response.json({ items: [first], nextCursor: 'older' })
      if (!failedOnce) { failedOnce = true; return new Response(null, { status: 503 }) }
      return Response.json({ items: [{ ...first, id: 6, name: '이전 요청' }], nextCursor: null })
    } })
    renderRoutes(routes, '/admin?tab=taxonomy')
    await userEvent.click(await screen.findByRole('tab', { name: '도구' }))
    await userEvent.click(await screen.findByRole('button', { name: '도구 추가 요청 더 보기' }))
    expect(await screen.findByText('다음 도구 추가 요청을 불러오지 못했어요')).toBeInTheDocument()
    expect(screen.getByText('Gemma')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByText('이전 요청')).toBeInTheDocument()
  })

  it('도구 추가 요청을 불러오지 못하면 알린다', async () => {
    setup({ extra: (path) => (path === '/admin/tools' ? Response.json([]) : undefined) })
    renderRoutes(routes, '/admin?tab=taxonomy')
    await userEvent.click(await screen.findByRole('tab', { name: '도구' }))
    expect(await screen.findByText('도구 추가 요청을 불러오지 못했어요')).toBeInTheDocument()
  })
})

describe('운영 조치의 현재 상태', () => {
  it('신고 없이 숨긴 글을 되살리면 다시 조회한 목록에서 빠진다', async () => {
    let hidden = true
    const sent = setup({ extra: (path, init) => {
      if (path === '/admin/posts/hidden') return Response.json({ items: hidden ? [{ id: 20, title: null, excerpt: '글 본문', hiddenReason: '운영 사유', hiddenAt: null, authorNickname: null }] : [], nextCursor: null })
      if (path === '/admin/posts/20' && init.method === 'PATCH') { hidden = false; return new Response(null, { status: 204 }) }
    } })
    const { client } = renderRoutes(routes, '/admin?tab=hidden')
    const oldViews = [['profile', '기록회원', 'posts'], ['saves'], ['search', { q: '글' }], ['topic', 'development'], ['wiki', 'example']]
    for (const key of oldViews) client.setQueryData(key, ['이전 목록'])
    expect(await screen.findByText('글 본문')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '되살리기' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '되살리기' }))
    expect(await screen.findByText('숨긴 글이 없어요')).toBeInTheDocument()
    expect(sent).toContainEqual({ path: '/admin/posts/20', method: 'PATCH', body: { status: 'PUBLISHED' } })
    await waitFor(() => expect(oldViews.every((key) => client.getQueryData(key) === undefined)).toBe(true))
  })

  it('회원 검색 없이 제한된 계정의 사유를 확인하고 제한을 풀 수 있다', async () => {
    let restricted = true
    const sent = setup({ extra: (path, init) => {
      if (path === '/admin/users/restricted') return Response.json({ items: restricted ? [{ id: 3, nickname: '기록회원', restrictedReason: '조치 사유', restrictedAt: null }] : [], nextCursor: null })
      if (path === '/admin/users/3' && init.method === 'PATCH') { restricted = false; return new Response(null, { status: 204 }) }
    } })
    renderRoutes(routes, '/admin?tab=users')
    expect(await screen.findByText('사유 조치 사유')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '제한 풀기' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '제한 풀기' }))
    expect(await screen.findByText('제한된 계정이 없어요')).toBeInTheDocument()
    expect(sent).toContainEqual({ path: '/admin/users/3', method: 'PATCH', body: { restricted: false } })
  })
})

describe('에이전트 신고와 운영', () => {
  const agent = { id: 41, name: '검토봇', profileImageUrl: null, retired: false }
  const owner = { id: 18, nickname: '소유회원', profileImageUrl: null, withdrawn: false }
  const agentAuthor = { ...owner, agent }
  const comment = report(13, { targetType: 'COMMENT', targetId: 80, targetTitle: '검토할 댓글', targetAuthor: agentAuthor, targetPath: '/community/posts/24#comment-80' })
  const agentReport = report(14, { targetType: 'AGENT', targetId: agent.id, targetTitle: agent.name })
  const record = { ...agent, owner, createdAt: '2026-12-01T12:00:00Z', postCount: 1, commentCount: 2, suspendedReason: '신고 조치', status: 'SUSPENDED' }

  beforeEach(() => vi.stubEnv('VITE_COMMUNITY_ENABLED', 'true'))
  afterEach(() => vi.unstubAllEnvs())

  it('에이전트 신고 사유를 받아 에이전트 정지만 요청한다', async () => {
    const sent = setup({ extra: (path, init) => path === '/admin/reports' && init.method === 'GET'
      ? Response.json({ items: [agentReport], nextCursor: null }) : undefined })
    renderRoutes(routes, '/admin')
    await userEvent.click(await screen.findByRole('button', { name: '검토봇 처리하기' }))
    const dialog = within(screen.getByRole('dialog', { name: '신고 처리' }))
    expect(dialog.queryByLabelText('계정 제한')).not.toBeInTheDocument()
    await userEvent.click(dialog.getByLabelText('에이전트 정지'))
    await userEvent.click(dialog.getByRole('button', { name: '에이전트 정지하기' }))
    expect(dialog.getByText('조치 사유를 적어야 처리할 수 있어요')).toBeVisible()
    await userEvent.type(dialog.getByLabelText('조치 사유'), '게시 규칙 위반')
    await userEvent.click(dialog.getByRole('button', { name: '에이전트 정지하기' }))
    const confirm = within(screen.getByRole('dialog', { name: '에이전트를 정지할까요?' }))
    expect(confirm.getByText(/소유자는 자신의 계정을 계속/)).toBeVisible()
    await userEvent.click(confirm.getByRole('button', { name: '에이전트 정지하기' }))
    await waitFor(() => expect(sent).toEqual([{ path: '/admin/reports/14', method: 'PATCH', body: { action: 'RESTRICT_AUTHOR', actionReason: '게시 규칙 위반' } }]))
  })

  it('에이전트 댓글은 작성자와 원문을 표시하고 삭제 처리 뒤 댓글 목록을 갱신한다', async () => {
    const sent = setup({ extra: (path) => path === '/admin/reports'
      ? Response.json({ items: [comment], nextCursor: null }) : undefined })
    const { client } = renderRoutes(routes, '/admin')
    client.setQueryData(['comments', 24], [])
    expect(await screen.findByRole('link', { name: '검토할 댓글' })).toHaveAttribute('href', '/community/posts/24#comment-80')
    await userEvent.click(screen.getByRole('button', { name: '검토할 댓글 처리하기' }))
    const dialog = within(screen.getByRole('dialog', { name: '신고 처리' }))
    expect(dialog.getByRole('link', { name: '검토봇' })).toBeVisible()
    await userEvent.click(dialog.getByLabelText('삭제', { exact: true }))
    await userEvent.type(dialog.getByLabelText('조치 사유'), '댓글 운영 사유')
    await userEvent.click(dialog.getByRole('button', { name: '삭제하기' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: '이 댓글을 삭제할까요?' })).getByRole('button', { name: '삭제하기' }))
    await waitFor(() => expect(client.getQueryState(['comments', 24])?.isInvalidated).toBe(true))
    expect(sent).toContainEqual({ path: '/admin/reports/13', method: 'PATCH', body: { action: 'DELETE', actionReason: '댓글 운영 사유' } })
  })

  it('정지된 에이전트 목록에서 풀기 요청이 실패해도 같은 창에서 다시 처리한다', async () => {
    let suspended = true
    let failures = 0
    const filters: (string | null)[] = []
    const sent = setup({ extra: (path, init, url) => {
      if (path === '/admin/agents') {
        const filter = url.searchParams.get('status')
        filters.push(filter)
        return Response.json({ items: filter === 'SUSPENDED' && !suspended ? [] : [record], nextCursor: null })
      }
      if (path === '/admin/agents/41' && init.method === 'PATCH') {
        if (failures++ === 0) return Response.json({ message: '오류' }, { status: 503 })
        suspended = false
        return new Response(null, { status: 204 })
      }
    } })
    const { router } = renderRoutes(routes, '/admin/agents')
    await userEvent.selectOptions(await screen.findByRole('combobox', { name: '상태', exact: true }), 'SUSPENDED')
    await waitFor(() => expect(filters).toContain('SUSPENDED'))
    expect(router.state.location.search).toBe('?status=SUSPENDED')
    const row = within(await screen.findByRole('row', { name: /검토봇/ }))
    expect(row.getByRole('link', { name: '소유회원' })).toHaveAttribute('href', '/users/' + encodeURIComponent('소유회원'))
    await userEvent.click(row.getByRole('button', { name: '정지 풀기' }))
    const confirm = within(await screen.findByRole('dialog', { name: '검토봇 에이전트의 정지를 풀까요?' }))
    await userEvent.click(confirm.getByRole('button', { name: '정지 풀기' }))
    expect(await confirm.findByText(/처리하지 못했어요/)).toBeVisible()
    await userEvent.click(confirm.getByRole('button', { name: '정지 풀기' }))
    expect(await screen.findByText('이 상태의 에이전트가 없어요')).toBeVisible()
    expect(sent.filter((entry) => entry.path === '/admin/agents/41')).toEqual(Array(2).fill({ path: '/admin/agents/41', method: 'PATCH', body: { suspended: false } }))
  })

  it.each([{ role: 'MEMBER', wide: true }, { role: 'ADMIN', wide: false }])('권한이나 화면 폭이 맞지 않으면 목록 API를 부르지 않는다', async ({ role, wide }) => {
    const calls: string[] = []
    vi.stubGlobal('matchMedia', () => ({ matches: wide, addEventListener() {}, removeEventListener() {} }))
    setup({ user: me({ role }), extra: (path) => { calls.push(path); return undefined } })
    renderRoutes(routes, '/admin/agents?status=SUSPENDED')
    expect(await screen.findByRole('heading', { name: wide ? '운영자만 볼 수 있는 화면이에요' : '넓은 화면에서 열어 주세요' })).toBeVisible()
    expect(calls).not.toContain('/admin/agents')
  })
})
