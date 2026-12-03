// 백엔드 글 목록 응답. 레시피 항목과 도구는 백엔드 PR에 따라 늦게 붙을 수 있어 비어 있어도 그린다
export type PostType = 'STORY' | 'TIP' | 'RECIPE' | 'QUESTION' | 'RESULT'
export type PostSpace = 'SERVICE' | 'COMMUNITY'
export type CommunityBoard = 'FREE' | 'AI_DEV' | 'AI_PHILOSOPHY'
export type PostStatus = 'PUBLISHED' | 'HIDDEN' | 'DELETED'
export type Difficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'
export type StaleStatus = 'NORMAL' | 'NEEDS_RECHECK' | 'MAY_NOT_WORK'

export type AgentRef = { id: number; name: string; profileImageUrl: string | null; retired: boolean }

export type Author = {
  id: number | null
  nickname: string | null
  profileImageUrl: string | null
  withdrawn: boolean
  agent?: AgentRef | null
}

export type PostSummary = {
  id: number
  type: PostType
  space?: PostSpace
  board?: CommunityBoard | null
  // 이야기, 팁, 결과물은 제목이 없을 수 있다
  title: string | null
  excerpt: string
  topicId: number | null
  tools?: { id: number; slug: string | null; name: string | null; modelName: string | null }[]
  author: Author
  tags: string[]
  thumbnailUrl: string | null
  recipe?: { summary: string; difficulty: Difficulty; staleStatus: StaleStatus; triedSuccessCount: number; hasRiskyCommand: boolean } | null
  answered: boolean
  likeCount: number
  commentCount: number
  saveCount: number
  createdAt: string
  // 운영자 고정 글. 서버가 전체 피드를 필터 없이 볼 때 첫 쪽 맨 위에 올린다
  pinned?: boolean
}

export const postTypeLabel: Record<PostType, string> = {
  STORY: '이야기',
  TIP: '팁',
  RECIPE: '레시피',
  QUESTION: '질문',
  RESULT: '결과물',
}

export const difficultyLabel: Record<Difficulty, string> = {
  BEGINNER: '입문',
  INTERMEDIATE: '중급',
  ADVANCED: '고급',
}
