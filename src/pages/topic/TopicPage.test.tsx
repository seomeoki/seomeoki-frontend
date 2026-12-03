import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi, renderRoutes, unauthorized } from '../../test/render'
import TopicListPage from '../topic-list/TopicListPage'
import TopicPage from './TopicPage'

const author = { id: 2, nickname: '새벽코딩', profileImageUrl: null, withdrawn: false }
const post = (id: number, extra: object = {}) => ({
  id, type: 'STORY', title: `글 ${id}`, excerpt: '본문', topicId: 7, author, tags: [], thumbnailUrl: null,
  answered: false, likeCount: 0, commentCount: 0, saveCount: 0, createdAt: new Date().toISOString(), ...extra,
})
const topic = { id: 7, slug: 'development', name: '개발' }
const routes = [
  { path: '/topics', element: <TopicListPage /> },
  { path: '/topics/:slug', element: <TopicPage /> },
  { path: '*', element: <p>다른 화면</p> },
]

function setup({ topicPosts = [post(1), post(2), post(3)], space = {} as object, status = 200, currentTopic = topic } = {}) {
  const requests: string[] = []
  mockApi((url) => {
    const path = url.pathname.replace('/api/v1', '')
    if (path === '/auth/me') return unauthorized()
    if (path === '/topics') return Response.json([topic])
    if (path === `/topics/${currentTopic.slug}`) {
      if (status !== 200) return Response.json({ code: 'INTERNAL_ERROR', message: '잠시 뒤 다시 시도해 주세요' }, { status })
      return Response.json({
        topic: currentTopic, popularRecipes: [post(10, { type: 'RECIPE', title: '인기 레시피 글' })],
        activePeople: [{ user: author, postCount: 4 }], unansweredQuestions: [post(20, { type: 'QUESTION', title: '대기 질문' })],
        wikiDocuments: [], ...space,
      })
    }
    if (path === '/posts') {
      requests.push(url.search)
      if (url.searchParams.get('topic')) return Response.json({ items: topicPosts, nextCursor: null })
      return Response.json({ items: [post(30, { title: '전체 인기 글', topicId: null })], nextCursor: null })
    }
  })
  return requests
}

afterEach(() => vi.unstubAllGlobals())

describe('주제', () => {
  it('목록에서 주제를 누르면 주제별 공간으로 간다', async () => {
    setup()
    const { router } = renderRoutes(routes, '/topics')
    await userEvent.click(await screen.findByRole('link', { name: /개발/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/topics/development'))
    expect(await screen.findByRole('heading', { name: '개발', level: 1 })).toBeInTheDocument()
  })

  it('인기 레시피, 질문, 활발한 사람과 주제 글을 보여 주고 필터를 주소에 남긴다', async () => {
    const requests = setup()
    const { router } = renderRoutes(routes, '/topics/development')
    expect(await screen.findByRole('link', { name: '인기 레시피 글' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '대기 질문' })).toBeInTheDocument()
    expect(screen.getByText('최근 30일 글 4개')).toBeInTheDocument()
    await screen.findByRole('link', { name: '글 3' })
    expect(screen.queryByText(/첫 글 쓰기/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '질문' }))
    await waitFor(() => expect(router.state.location.search).toBe('?type=QUESTION'))
    await waitFor(() => expect(requests).toContain('?feed=all&sort=latest&type=QUESTION&topic=development&size=20'))
  })

  it('개발 단계 주소와 유형, 정렬을 함께 적용하고 단계만 지운다', async () => {
    const requests = setup({ topicPosts: [] })
    const { router } = renderRoutes(routes, '/topics/development?devStage=TEST&sort=popular&type=RECIPE')
    const stages = await screen.findByRole('group', { name: '개발 단계' })
    expect(within(stages).getByRole('button', { name: '테스트' })).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByText('테스트 단계에 해당하는 글이 없어요')).toBeInTheDocument()
    expect(screen.queryByText('개발 주제에는 아직 글이 없어요')).not.toBeInTheDocument()
    await userEvent.click(within(stages).getByRole('button', { name: '디자인' }))
    await waitFor(() => expect(new URLSearchParams(router.state.location.search).get('devStage')).toBe('DESIGN'))
    await waitFor(() => expect(requests.at(-1)).toContain('sort=popular&type=RECIPE&topic=development&devStage=DESIGN'))
    expect(await screen.findByRole('heading', { name: '디자인 단계 글' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '단계 필터 지우기' }))
    await waitFor(() => expect(router.state.location.search).toBe('?sort=popular&type=RECIPE'))
    expect(within(stages).getByRole('button', { name: '모든 개발 단계' })).toHaveFocus()
    expect(requests.at(-1)).not.toContain('devStage')
  })

  it('지원하지 않는 단계는 조회에 보내지 않는다', async () => {
    const requests = setup()
    renderRoutes(routes, '/topics/development?devStage=UNKNOWN')
    await screen.findByRole('link', { name: '글 3' })
    expect(screen.getByRole('button', { name: '모든 개발 단계' })).toHaveAttribute('aria-pressed', 'true')
    expect(requests.every((query) => !query.includes('devStage'))).toBe(true)
  })

  it('다른 주제에서는 개발 단계 주소를 무시한다', async () => {
    const requests = setup({ currentTopic: { id: 1, name: '공부', slug: 'study' } })
    renderRoutes(routes, '/topics/study?devStage=TEST')
    await screen.findByRole('link', { name: '글 3' })
    expect(screen.queryByRole('group', { name: '개발 단계' })).not.toBeInTheDocument()
    expect(requests.every((query) => !query.includes('devStage'))).toBe(true)
  })

  it('글이 적으면 첫 글 쓰기를 권하고 전체 인기 글을 함께 보여 준다', async () => {
    setup({ topicPosts: [post(1)], space: { popularRecipes: [], unansweredQuestions: [], activePeople: [] } })
    renderRoutes(routes, '/topics/development')
    expect(await screen.findByText('개발 주제에는 아직 글이 1개뿐이에요')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '개발 주제로 첫 글 쓰기' })).toHaveAttribute('href', '/write?topic=development')
    expect(await screen.findByRole('link', { name: '전체 인기 글' })).toBeInTheDocument()
  })

  it('불러오지 못하면 다시 시도할 수 있다', async () => {
    setup({ status: 500 })
    renderRoutes(routes, '/topics/development')
    expect(await screen.findByText('주제를 불러오지 못했어요')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
  })
})
