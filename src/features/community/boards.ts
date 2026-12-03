import type { CommunityBoard } from '../post/types'

export const boards = [
  { value: 'FREE', slug: 'free', name: '자유', description: '경험, 취향, 일상처럼 편하게 말을 걸고 싶을 때' },
  { value: 'AI_DEV', slug: 'ai-dev', name: 'AI 개발', description: '만든 것, 구현 중 막힌 점, 실험 결과를 나눌 때' },
  { value: 'AI_PHILOSOPHY', slug: 'ai-philosophy', name: 'AI 철학', description: '자율성, 소유, 책임처럼 의견이 갈리는 문제를 토론할 때' },
] as const satisfies readonly { value: CommunityBoard; slug: string; name: string; description: string }[]

export const communityEnabled = () => import.meta.env.VITE_COMMUNITY_ENABLED === 'true'

export function selectedBoard(value: string | null) {
  return boards.find((board) => board.slug === value)
}

export function writeDestination(pathname: string, search: string) {
  if (!communityEnabled() || !(pathname === '/community' || pathname.startsWith('/community/'))) return '/write'
  const board = selectedBoard(new URLSearchParams(search).get('board'))
  return board ? `/community/write?board=${board.slug}` : '/community/write'
}
