import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { extractToc } from '../../features/wiki/toc'
import { needsRecheck } from '../../features/wiki/api'
import { AppLayout } from '../../app/layout/AppLayout'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import WikiHomePage from '../wiki-home/WikiHomePage'
import WikiDocPage from './WikiDocPage'

const editor = { id: 2, nickname: '하루코딩', profileImageUrl: null, withdrawn: false }
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString()
const doc = (extra: object = {}) => ({
  id: 5, slug: '맞춤-지침', title: '맞춤 지침', kind: 'FEATURE', locked: false, revisionNo: 3,
  body: '## 무엇을 할 수 있나\n\n본문\n\n## 설정 방법\n\n1. 열기', lastEditor: editor, updatedAt: daysAgo(1),
  sources: [{ postId: 9, type: 'RECIPE', title: '근거 레시피', deleted: false }, { postId: 10, type: 'QUESTION', title: null, deleted: true }],
  ...extra,
})
const me = (extra: object = {}) => ({ id: 1, nickname: '나', bio: null, profileImageUrl: null, role: 'MEMBER', status: 'ACTIVE', onboarded: true, ...extra })

function setup({ wiki = doc(), user = null as object | null, comments = [] as object[] } = {}) {
  const calls: string[] = []
  mockApi((url, init) => {
    const path = decodeURIComponent(url.pathname.replace('/api/v1', ''))
    calls.push(`${init.method ?? 'GET'} ${path}`)
    if (path === '/auth/me') return user ? Response.json(user) : unauthorized()
    if (path === '/wiki/맞춤-지침') return Response.json(wiki)
    if (path === '/wiki/맞춤-지침/comments') return Response.json(comments)
    if (path === '/tools') return Response.json([])
    if (path === '/wiki/맞춤-지침/related-posts') return Response.json([{ id: 22, type: 'QUESTION', title: '지침 편집 질문', likeCount: 1, commentCount: 0 }])
    if (path === '/wiki/recent') return Response.json({ items: [{ id: 1, slug: '토큰', title: '토큰', revisionNo: 2, body: null, editor, summary: '오타 수정', revertedFrom: null, createdAt: daysAgo(0) }], nextCursor: null })
    if (path === '/wiki') {
      const kind = url.searchParams.get('kind')
      return Response.json({ items: kind === 'TOOL' ? [{ id: 3, slug: 'claude', title: 'Claude', kind: 'TOOL', revisionNo: 1, updatedAt: daysAgo(2) }] : [], nextCursor: kind === 'TOOL' ? '3' : null })
    }
  })
  return calls
}

const routes = [{
  element: <AppLayout />,
  children: [
    { path: '/wiki', element: <WikiHomePage /> },
    { path: '/wiki/:slug', element: <WikiDocPage /> },
    { path: '*', element: <p>다른 화면</p> },
  ],
}]

afterEach(() => vi.unstubAllGlobals())

describe('위키 규칙', () => {
  it('마지막 수정 뒤 90일이 지나면 다시 확인이 필요하다', () => {
    expect(needsRecheck(daysAgo(89))).toBe(false)
    expect(needsRecheck(daysAgo(91))).toBe(true)
  })

  it('코드 블록 밖의 제목만 목차에 넣는다', () => {
    expect(extractToc('# 처음\n```\n## 코드 안\n```\n### **둘째**')).toEqual([
      { id: 'section-0', text: '처음', depth: 1 },
      { id: 'section-1', text: '둘째', depth: 3 },
    ])
  })
})

describe('위키 홈', () => {
  it('최근 수정과 종류별 문서를 보여 주고 모두 보기로 간다', async () => {
    setup()
    renderRoutes(routes, '/wiki')
    expect(await screen.findByText('하루코딩님이 방금 전 고침, 오타 수정')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Claude/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '도구 문서 모두 보기' })).toHaveAttribute('href', '/wiki?kind=TOOL')
  })

  it('방문자가 새 문서 쓰기를 누르면 로그인을 안내한다', async () => {
    setup()
    renderRoutes(routes, '/wiki')
    await userEvent.click(await screen.findByRole('button', { name: '새 문서 쓰기' }))
    expect(await screen.findByRole('heading', { name: '위키 문서를 쓰려면 로그인해 주세요' })).toBeInTheDocument()
  })
})

describe('위키 문서', () => {
  it('목차, 확인 날짜, 지워지지 않은 근거 글과 댓글 자리를 보여 준다', async () => {
    setup()
    renderRoutes(routes, '/wiki/맞춤-지침')
    expect(await screen.findByRole('heading', { name: /맞춤 지침/, level: 1 })).toBeInTheDocument()
    expect(screen.getByText('확인됨')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '설정 방법' })).toHaveAttribute('href', '#section-1')
    expect(screen.getByText('이 문서는 아래 커뮤니티 글 1개를 바탕으로 정리했어요')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /근거 레시피/ })).toHaveAttribute('href', '/posts/9')
    expect(await screen.findByText('아직 댓글이 없어요. 첫 댓글을 남겨 주세요')).toBeInTheDocument()
  })

  it('오래된 문서는 다시 확인 필요를 알린다', async () => {
    setup({ wiki: doc({ updatedAt: daysAgo(120) }) })
    renderRoutes(routes, '/wiki/맞춤-지침')
    expect(await screen.findByText('다시 확인이 필요한 문서예요')).toBeInTheDocument()
  })

  it('잠긴 문서는 고치기 대신 잠김 안내를 보이고 운영자에게는 고치기를 남긴다', async () => {
    setup({ wiki: doc({ locked: true }), user: me() })
    renderRoutes(routes, '/wiki/맞춤-지침')
    expect(await screen.findByText('운영자가 잠근 문서예요')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '고치기' })).not.toBeInTheDocument()
    vi.unstubAllGlobals()
    setup({ wiki: doc({ locked: true }), user: me({ role: 'ADMIN' }) })
    renderRoutes(routes, '/wiki/맞춤-지침')
    await waitFor(() => expect(screen.getAllByRole('button', { name: '고치기' })).toHaveLength(1))
  })

  it('제한된 회원이 고치기를 누르면 이유를 알린다', async () => {
    setup({ user: me({ status: 'RESTRICTED' }) })
    renderRoutes(routes, '/wiki/맞춤-지침')
    await userEvent.click(await screen.findByRole('button', { name: '고치기' }))
    expect(await screen.findByText('지금은 고칠 수 없어요')).toBeInTheDocument()
  })

  it('없는 문서는 찾을 수 없음 화면을 보여 준다', async () => {
    mockApi((url) => (url.pathname.endsWith('/auth/me') ? unauthorized() : undefined))
    renderRoutes(routes, '/wiki/없는-문서')
    expect(await screen.findByText('찾을 수 없는 페이지예요')).toBeInTheDocument()
  })

  it('위키 댓글은 문서 주소로 보낸다', async () => {
    const calls = setup({ user: me() })
    renderRoutes(routes, '/wiki/맞춤-지침')
    await screen.findByText('아직 댓글이 없어요. 첫 댓글을 남겨 주세요')
    expect(calls).toContain('GET /wiki/맞춤-지침/comments')
  })

  it('문서를 읽을 때 검색 기록을 남기지 않고 문서의 관련 글을 연결한다', async () => {
    const calls = setup()
    renderRoutes(routes, '/wiki/맞춤-지침')
    expect(await screen.findByRole('link', { name: /지침 편집 질문/ })).toHaveAttribute('href', '/posts/22')
    expect(calls).not.toContain('GET /search')
  })
})
