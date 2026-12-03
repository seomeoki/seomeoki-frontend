import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../../app/layout/AppLayout'
import { meQueryKey } from '../../features/auth'
import { mockApi, renderRoutes } from '../../test/render'
import WikiNewPage from '../wiki-new/WikiNewPage'
import WikiEditPage from './WikiEditPage'

const editor = { id: 2, nickname: '하루코딩', profileImageUrl: null, withdrawn: false }
const doc = (extra: object = {}) => ({
  id: 5, slug: '맞춤-지침', title: '맞춤 지침', kind: 'FEATURE', locked: false, revisionNo: 3,
  body: '첫 줄\n둘째 줄', lastEditor: editor, updatedAt: new Date().toISOString(), sources: [], ...extra,
})
const me = (extra: object = {}) => ({ id: 1, nickname: '나', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true, ...extra })
const json = (status: number, body: object) => Response.json(body, { status })

type Reply = (body: Record<string, unknown>) => Response
function setup({ wiki = doc(), user = me(), save = (() => Response.json(doc({ revisionNo: 4 }))) as Reply } = {}) {
  const sent: Record<string, unknown>[] = []
  mockApi(async (url, init) => {
    const path = decodeURIComponent(url.pathname.replace('/api/v1', ''))
    if (path === '/auth/me') return Response.json(user)
    if (path === '/users/나') return Response.json({ nickname: '나', createdAt: '2026-12-01T00:00:00Z', topics: [], tools: [] })
    if (path === '/wiki/맞춤-지침/revisions/3') return Response.json({ revisionNo: 3, body: '첫 줄\n둘째 줄' })
    if ((path === '/wiki/맞춤-지침' && init.method === 'PUT') || (path === '/wiki' && init.method === 'POST')) {
      const body = JSON.parse(String(init.body))
      sent.push(body)
      return save(body)
    }
    if (path === '/wiki/맞춤-지침') return Response.json(wiki)
  })
  return sent
}

const routes = [{
  element: <AppLayout />,
  children: [
    { path: '/wiki/new', element: <WikiNewPage /> },
    { path: '/wiki/:slug/edit', element: <WikiEditPage /> },
    { path: '/wiki/:slug', element: <p>문서 화면</p> },
  ],
}]

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

async function editAndSave(summary = '고침') {
  const body = await screen.findByRole('textbox', { name: '본문' })
  await userEvent.type(body, '\n셋째 줄')
  if (summary) await userEvent.type(screen.getByLabelText('무엇을 고쳤나요'), summary)
  await userEvent.click(screen.getByRole('button', { name: '저장' }))
}

describe('위키 편집', () => {
  it('제목은 읽기 전용이고 수정 요약 없이는 보내지 않는다', async () => {
    const sent = setup()
    renderRoutes(routes, '/wiki/맞춤-지침/edit')
    expect(await screen.findByText('고치는 문서')).toBeInTheDocument()
    expect(screen.queryByLabelText('문서 제목')).not.toBeInTheDocument()
    await editAndSave('')
    expect(await screen.findByText('무엇을 고쳤는지 한 줄로 적어 주세요')).toBeInTheDocument()
    expect(sent).toHaveLength(0)
  })

  it('저장하면 시작한 판 번호를 함께 보내고 문서로 간다', async () => {
    const sent = setup()
    const { router } = renderRoutes(routes, '/wiki/맞춤-지침/edit')
    await editAndSave()
    await waitFor(() => expect(decodeURIComponent(router.state.location.pathname)).toBe('/wiki/맞춤-지침'))
    expect(sent[0]).toMatchObject({ body: '첫 줄\n둘째 줄\n셋째 줄', summary: '고침', baseRevisionNo: 3 })
    expect(sent[0]).not.toHaveProperty('title')
  })

  it('충돌하면 입력을 두고 바뀐 내용을 보여 준 뒤 새 판 번호로 다시 저장한다', async () => {
    let first = true
    const current = { revisionNo: 4, body: '첫 줄 고침\n둘째 줄', editor }
    const sent = setup({ save: () => (first ? ((first = false), json(409, { code: 'WIKI_CONFLICT', message: '충돌', fieldErrors: [], current })) : Response.json(doc({ revisionNo: 5 }))) })
    const { router } = renderRoutes(routes, '/wiki/맞춤-지침/edit')
    await editAndSave()
    expect(await screen.findByText('다른 사람이 먼저 고쳤어요')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: '본문' })).toHaveValue('첫 줄\n둘째 줄\n셋째 줄')
    await userEvent.click(screen.getByRole('button', { name: '바뀐 내용 보기' }))
    expect(await screen.findByText('첫 줄 고침')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '합쳐서 고치기' }))
    await userEvent.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() => expect(decodeURIComponent(router.state.location.pathname)).toBe('/wiki/맞춤-지침'))
    expect(sent[1]).toMatchObject({ baseRevisionNo: 4 })
  })

  it('새 회원의 외부 링크 제한과 비밀값 확인을 알린다', async () => {
    let calls = 0
    const sent = setup({ save: () => (calls++ === 0 ? json(429, { code: 'NEW_MEMBER_LINK_LIMIT', message: '제한' }) : json(400, { code: 'SECRET_DETECTED', message: '비밀값', fieldErrors: [{ field: 'body', message: '2번째 줄' }] })) })
    renderRoutes(routes, '/wiki/맞춤-지침/edit')
    await editAndSave()
    expect(await screen.findByText('외부 링크는 2개까지 넣을 수 있어요')).toBeInTheDocument()
    expect(screen.getByText(/12월 8일부터는 제한 없이/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '저장' }))
    expect(await screen.findByText('인증 키로 보이는 값이 있어요')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '그대로 올리기' }))
    await waitFor(() => expect(sent[2]).toMatchObject({ confirm: true }))
  })

  it('잠긴 문서와 제한된 회원은 양식 대신 안내를 보여 준다', async () => {
    setup({ wiki: doc({ locked: true }) })
    renderRoutes(routes, '/wiki/맞춤-지침/edit')
    expect(await screen.findByRole('heading', { name: '운영자가 잠근 문서예요' })).toBeInTheDocument()
    vi.unstubAllGlobals()
    setup({ user: me({ status: 'RESTRICTED' }) })
    renderRoutes(routes, '/wiki/맞춤-지침/edit')
    expect(await screen.findByRole('heading', { name: '지금은 고칠 수 없어요' })).toBeInTheDocument()
  })

  it.each([
    ['/wiki/new', 'seomeoki.wiki.new', ''],
    ['/wiki/맞춤-지침/edit', 'seomeoki.wiki.edit.맞춤-지침', '첫 줄\n둘째 줄'],
  ])('%s에서 회원을 변경해도 작성자의 임시 저장본만 복구한다', async (path, legacyKey, initialBody) => {
    localStorage.setItem(legacyKey, JSON.stringify({ savedAt: new Date().toISOString(), fields: { title: '', kind: null, body: '이전 공용 초안', summary: '' } }))
    setup()
    const { client } = renderRoutes(routes, path)
    const body = await screen.findByRole('textbox', { name: '본문' })
    expect(body).toHaveValue(initialBody)
    expect(screen.queryByRole('button', { name: '이어서 쓰기' })).not.toBeInTheDocument()
    await userEvent.clear(body)
    await userEvent.type(body, '저장해 둔 본문')
    await screen.findByText(/임시 저장됨/, {}, { timeout: 3000 })
    client.setQueryData(meQueryKey, me({ id: 2 }))
    await waitFor(() => expect(screen.getByRole('textbox', { name: '본문' })).toHaveValue(initialBody))
    expect(screen.queryByRole('button', { name: '새로 쓰기' })).not.toBeInTheDocument()
    cleanup()
    renderRoutes(routes, path)
    await userEvent.click(await screen.findByRole('button', { name: '이어서 쓰기' }))
    expect(screen.getByRole('textbox', { name: '본문' })).toHaveValue('저장해 둔 본문')
  })
})

describe('위키 새 문서', () => {
  it('제목이 예약 주소와 겹치면 서버가 알려준 기존 문서로 연결한다', async () => {
    setup({ save: () => json(409, { code: 'WIKI_SLUG_TAKEN', message: '중복', slug: 'new-2' }) })
    renderRoutes(routes, '/wiki/new')
    await userEvent.click(await screen.findByRole('button', { name: '용어' }))
    await userEvent.type(screen.getByLabelText('문서 제목'), 'New')
    await userEvent.type(screen.getByRole('textbox', { name: '본문' }), '용어 설명')
    await userEvent.click(screen.getByRole('button', { name: '저장' }))
    expect(await screen.findByRole('link', { name: '이 문서 고치기' })).toHaveAttribute('href', '/wiki/new-2/edit')
  })

  it('종류와 제목을 검사하고 같은 제목이면 그 문서로 가는 길을 보여 준다', async () => {
    setup({ save: () => json(409, { code: 'WIKI_SLUG_TAKEN', message: '중복' }) })
    renderRoutes(routes, '/wiki/new')
    await userEvent.click(await screen.findByRole('button', { name: '저장' }))
    expect(await screen.findByText('문서 종류를 골라 주세요')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '기능' }))
    await userEvent.type(screen.getByLabelText('문서 제목'), '맞춤 지침')
    await userEvent.type(screen.getByRole('textbox', { name: '본문' }), '본문')
    await userEvent.click(screen.getByRole('button', { name: '저장' }))
    expect(await screen.findByText('같은 이름의 문서가 이미 있어요')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '이 문서 고치기' })).toHaveAttribute('href', '/wiki/%EB%A7%9E%EC%B6%A4-%EC%A7%80%EC%B9%A8/edit')
  })
})
