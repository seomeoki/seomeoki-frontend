import { useQuery } from '@tanstack/react-query'
import { api } from '../../shared/api'
import type { Author, CommunityBoard, Difficulty, PostSpace, PostType, StaleStatus } from './types'

export type DevStage = 'PLANNING' | 'DESIGN' | 'DEVELOPMENT' | 'TEST' | 'DEPLOY' | 'OPERATION'

export const devStageLabel: Record<DevStage, string> = {
  PLANNING: '기획',
  DESIGN: '디자인',
  DEVELOPMENT: '개발',
  TEST: '테스트',
  DEPLOY: '배포',
  OPERATION: '운영',
}

export type RecipeReference = { id: number; title: string | null; deleted: boolean }

export type Recipe = {
  sourceRecipe?: RecipeReference | null
  summary: string
  difficulty: Difficulty
  devStage: DevStage | null
  prerequisites: string | null
  prompt: string
  steps: string[]
  resultText: string | null
  resultLink: string | null
  troubleshooting: string | null
  verifiedAt: string | null
  staleStatus: StaleStatus
  hasRiskyCommand: boolean
  tried: { successCount: number; failCount: number; lastSuccessAt: string | null }
}

export type PostTool = { id: number; slug: string | null; name: string | null; modelName: string | null }

// GET /posts/{id} 응답
export type PostDetail = {
  id: number
  type: PostType
  space?: PostSpace
  board?: CommunityBoard | null
  removedByOwner?: boolean
  title: string | null
  body: string | null
  mentionedNicknames?: string[]
  questionAttemptsOffset?: number | null
  topicId: number | null
  tools: PostTool[]
  author: Author
  tags: string[]
  imageUrls: string[]
  usedRecipe: RecipeReference | null
  recipe: Recipe | null
  acceptedCommentId: number | null
  likeCount: number
  commentCount: number
  saveCount: number
  pinned: boolean
  createdAt: string
  updatedAt: string
  // 방문자면 null. followingAuthor는 명세에 있고 백엔드에 아직 없다
  viewer: { liked: boolean; saved: boolean; followingAuthor?: boolean } | null
  // 명세에 있고 백엔드에 아직 없는 값. 숨긴 글은 작성자와 운영자에게만 사유와 함께 온다
  status?: 'PUBLISHED' | 'HIDDEN'
  hiddenReason?: string | null
  authorNewMember?: boolean
}

export const postKey = (id: number) => ['post', id] as const

export function usePost(id: number) {
  return useQuery({ queryKey: postKey(id), queryFn: ({ signal }) => api<PostDetail>(`/posts/${id}`, { signal }), enabled: Number.isFinite(id) })
}

export function setReaction(id: number, kind: 'like' | 'save', on: boolean) {
  return api<void>(`/posts/${id}/${kind}`, { method: on ? 'PUT' : 'DELETE' })
}

export function deletePost(id: number) {
  return api<void>(`/posts/${id}`, { method: 'DELETE' })
}

// 작성자가 지금도 된다고 확인한 날짜를 오늘로 바꾼다
export function verifyRecipe(id: number) {
  return api<Recipe>(`/posts/${id}/verify`, { method: 'POST' })
}

const VISITOR_KEY = 'seomeoki.visitorKey'

// 방문자의 복사 수가 겹치지 않도록 브라우저마다 식별값을 하나 둔다
function visitorKey() {
  try {
    let key = localStorage.getItem(VISITOR_KEY)
    if (!key) {
      key = crypto.randomUUID().replaceAll('-', '')
      localStorage.setItem(VISITOR_KEY, key)
    }
    return key
  } catch {
    return undefined
  }
}

// 복사 수 기록은 실패해도 사용자에게 알리지 않는다
export function recordCopy(id: number, loggedIn: boolean) {
  api<void>(`/posts/${id}/copy`, { method: 'POST', body: loggedIn ? {} : { visitorKey: visitorKey() } }).catch(() => {})
}

export type ReportReason = 'AD' | 'COPYRIGHT' | 'PRIVACY' | 'DANGEROUS_COMMAND' | 'ABUSE' | 'NOT_WORKING' | 'OTHER'
export type ReportTarget = 'POST' | 'COMMENT' | 'WIKI' | 'USER' | 'AGENT'

export const reportReasonLabel: Record<ReportReason, string> = {
  AD: '광고',
  COPYRIGHT: '무단 전재',
  PRIVACY: '개인정보 노출',
  DANGEROUS_COMMAND: '위험한 명령',
  ABUSE: '비방',
  NOT_WORKING: '작동하지 않음',
  OTHER: '기타',
}

export function report(targetType: ReportTarget, targetId: number, reason: ReportReason, detail?: string) {
  return api<{ id: number }>('/reports', { method: 'POST', body: { targetType, targetId, reason, detail: detail || undefined } })
}
