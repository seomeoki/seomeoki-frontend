import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import WikiHistoryPage from './WikiHistoryPage'

const editor = { id: 2, nickname: '하루코딩', profileImageUrl: null, withdrawn: false }
const gone = { id: null, nickname: null, profileImageUrl: null, withdrawn: true }
const doc = (extra: object = {}) => ({ id: 5, slug: '맞춤-지침', title: '맞춤 지침', kind: 'FEATURE', locked: false, revisionNo: 3, body: '', lastEditor: editor, updatedAt: new Date().toISOString(), sources: [], ...extra })
const rev = (no: number, extra: object = {}) => ({ id: no, slug: '맞춤-지침', title: '맞춤 지침', revisionNo: no, body: null, editor, summary: `${no}판 요약`, revertedFrom: null, createdAt: '2026-12-01T03:00:00Z', ...extra })
const bodies: Record<number, string> = { 1: '첫 줄', 2: '첫 줄\n둘째 줄', 3: '첫 줄 고침\n둘째 줄', 4: '첫 줄 고침\n둘째 줄\n새 판의 줄' }
const me = (extra: object = {}) => ({ id: 1, nickname: '나', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true, ...extra })

function setup({ wiki = doc(), loadWiki = () => wiki, user = me() as object | null, revert = () => Response.json(doc({ revisionNo: 4 })) } = {}) {
  const sent: unknown[] = []
  mockApi((url, init) => {
    const path = decodeURIComponent(url.pathname.replace('/api/v1', ''))
    if (path === '/auth/me') return user ? Response.json(user) : unauthorized()
    if (path === '/wiki/맞춤-지침') return Response.json(loadWiki())
    if (path === '/wiki/맞춤-지침/revisions') return Response.json({ items: [rev(4), rev(3), rev(2, { editor: gone, revertedFrom: 1 }), rev(1)].slice(4 - wiki.revisionNo), nextCursor: null })
    const one = /\/revisions\/(\d)$/.exec(path)
    if (one) return Response.json(rev(Number(one[1]), { body: bodies[Number(one[1])] }))
    if (path === '/wiki/맞춤-지침/revert') {
      sent.push(JSON.parse(String(init.body)))
      return revert()
    }
  })
  return sent
}

const routes = [{ element: <AppLayout />, children: [
  { path: '/wiki/:slug/history', element: <WikiHistoryPage /> },
  { path: '/wiki/:slug', element: <p>문서 화면</p> },
] }]

afterEach(() => vi.unstubAllGlobals())

describe('수정 이력', () => {
  it('판 목록에 편집자와 요약, 되돌림 표시를 보여 주고 지금 판은 되돌리기가 없다', async () => {
    setup()
    renderRoutes(routes, '/wiki/맞춤-지침/history')
    expect(await screen.findByText('3판 요약')).toBeInTheDocument()
    expect(screen.getByText('1판으로 되돌림')).toBeInTheDocument()
    expect(screen.getByText('익명 기여자')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '3판으로 되돌리기' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '3판 바뀐 부분 비교' })).toHaveAttribute('href', expect.stringContaining('?from=2&to=3'))
  })

  it('되돌리기는 한 번 확인하고 지금 판 번호를 함께 보낸 뒤 문서로 간다', async () => {
    const sent = setup()
    const { router } = renderRoutes(routes, '/wiki/맞춤-지침/history')
    await userEvent.click(await screen.findByRole('button', { name: '1판으로 되돌리기' }))
    expect(await screen.findByText('1판으로 되돌릴까요?')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    await waitFor(() => expect(decodeURIComponent(router.state.location.pathname)).toBe('/wiki/맞춤-지침'))
    expect(sent[0]).toEqual({ revisionNo: 1, baseRevisionNo: 3 })
  })

  it('되돌리기에 실패하면 알리고 이력에 머문다', async () => {
    const sent = setup({ revert: () => Response.json({ code: 'WIKI_CONFLICT', message: '충돌', current: rev(4) }, { status: 409 }) })
    const { router, client } = renderRoutes(routes, '/wiki/맞춤-지침/history')
    await userEvent.click(await screen.findByRole('button', { name: '2판으로 되돌리기' }))
    client.setQueryData(['wiki', '맞춤-지침'], doc({ revisionNo: 4 }))
    await screen.findByText('4번 고쳤어요')
    await userEvent.click(await screen.findByRole('button', { name: '되돌리기' }))
    expect(sent).toEqual([{ revisionNo: 2, baseRevisionNo: 3 }])
    expect(await screen.findByText(/그사이 다른 사람이 문서를 고쳤어요/)).toBeInTheDocument()
    expect(router.state.location.pathname).toContain('/history')
  })

  it('잠긴 문서는 회원에게 되돌리기를 숨기고 방문자는 로그인을 안내한다', async () => {
    setup({ wiki: doc({ locked: true }) })
    renderRoutes(routes, '/wiki/맞춤-지침/history')
    expect(await screen.findByText(/운영자가 잠근 문서라 이전 판으로 되돌릴 수 없어요/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /되돌리기/ })).not.toBeInTheDocument()
    vi.unstubAllGlobals()
    setup({ user: null })
    renderRoutes(routes, '/wiki/맞춤-지침/history')
    await userEvent.click(await screen.findByRole('button', { name: '1판으로 되돌리기' }))
    expect(await screen.findByRole('heading', { name: '되돌리려면 로그인해 주세요' })).toBeInTheDocument()
  })

  it('판이 하나뿐이면 안내한다', async () => {
    setup({ wiki: doc({ revisionNo: 1 }) })
    renderRoutes(routes, '/wiki/맞춤-지침/history')
    expect(await screen.findByText(/아직 처음 쓴 판만 있어요/)).toBeInTheDocument()
  })
})

describe('변경 비교', () => {
  it('문서보다 새 판이 이력에 있으면 문서를 갱신해 그 판을 비교한다', async () => {
    const latest = doc({ revisionNo: 4 })
    const loadWiki = vi.fn(() => latest).mockReturnValueOnce(doc())
    setup({ wiki: latest, loadWiki })
    renderRoutes(routes, '/wiki/맞춤-지침/history')
    await userEvent.click(await screen.findByRole('link', { name: '4판 바뀐 부분 비교' }))
    expect(await screen.findByText('새 판의 줄')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: '비교할 판' })).toHaveValue('4')
    expect(loadWiki).toHaveBeenCalledTimes(2)
  })

  it('주소의 두 판을 줄 단위로 비교하고 고른 판을 주소에 남긴다', async () => {
    setup()
    const { router } = renderRoutes(routes, '/wiki/맞춤-지침/history?from=2&to=3')
    expect(await screen.findByText('1줄 추가, 1줄 삭제')).toBeInTheDocument()
    expect(screen.getByText('첫 줄 고침')).toBeInTheDocument()
    expect(screen.getAllByText('삭제된 줄').length).toBe(1)
    await userEvent.selectOptions(screen.getByLabelText('이전 판'), '1')
    await waitFor(() => expect(router.state.location.search).toBe('?from=1&to=3'))
  })
})
