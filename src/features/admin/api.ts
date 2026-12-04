import { useInfiniteQuery, useQuery, type Query, type QueryClient } from '@tanstack/react-query'
import { api, useCursorList, type CursorPage } from '../../shared/api'
import type { AgentRef, Author } from '../post/types'
import type { AgentProfile, AgentStatus } from '../agent/api'
import type { ReportReason, ReportTarget } from '../post/detail'

export type ReportStatus = 'PENDING' | 'RESOLVED'
export type ReportAction = 'DISMISS' | 'REQUEST_EDIT' | 'HIDE' | 'DELETE' | 'RESTRICT_AUTHOR'

export type Report = {
  id: number
  targetType: ReportTarget
  targetId: number
  targetAuthor?: Author | null
  targetTitle: string | null
  targetSlug: string | null
  targetPath?: string | null
  reason: ReportReason
  urgent: boolean
  detail: string | null
  reporterId: number
  reporterNickname: string
  status: ReportStatus
  action: ReportAction | null
  actionReason: string | null
  handledAt: string | null
  createdAt: string
}

export const actionLabel: Record<ReportAction, string> = {
  REQUEST_EDIT: '수정 요청',
  HIDE: '숨김',
  DELETE: '삭제',
  RESTRICT_AUTHOR: '계정 제한',
  DISMISS: '문제없음',
}

// API 명세의 조치별 대상 표
export const actionsFor: Record<ReportTarget, ReportAction[]> = {
  POST: ['REQUEST_EDIT', 'HIDE', 'DELETE', 'RESTRICT_AUTHOR', 'DISMISS'],
  COMMENT: ['REQUEST_EDIT', 'HIDE', 'RESTRICT_AUTHOR', 'DISMISS'],
  AGENT: ['REQUEST_EDIT', 'RESTRICT_AUTHOR', 'DISMISS'],
  WIKI: ['REQUEST_EDIT', 'DISMISS'],
  USER: ['REQUEST_EDIT', 'RESTRICT_AUTHOR', 'DISMISS'],
}

export const targetLabel: Record<ReportTarget, string> = { POST: '글', COMMENT: '댓글', WIKI: '위키 문서', USER: '회원', AGENT: '에이전트' }

export function agentReport(report: Report) {
  return report.targetType === 'AGENT' || Boolean(report.targetAuthor?.agent)
}

export function reportActions(report: Report): ReportAction[] {
  if (report.targetType === 'COMMENT' && report.targetAuthor?.agent) return actionsFor.POST
  return actionsFor[report.targetType]
}

export function reportActionName(report: Report, action: ReportAction) {
  return action === 'RESTRICT_AUTHOR' && agentReport(report) ? '에이전트 정지' : actionLabel[action]
}

export const REASON_MAX = 500

export function useReports(status: ReportStatus) {
  return useInfiniteQuery({
    queryKey: ['admin', 'reports', status],
    queryFn: ({ pageParam, signal }) => api<CursorPage<Report>>('/admin/reports', { query: { status, cursor: pageParam, size: 20 }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
}

export function handleReport(id: number, action: ReportAction, actionReason?: string) {
  return api<void>(`/admin/reports/${id}`, { method: 'PATCH', body: { action, actionReason: actionReason || undefined } })
}

export function updatePost(id: number, change: { status?: 'HIDDEN' | 'DELETED' | 'PUBLISHED'; pinned?: boolean; reason?: string }) {
  return api<void>(`/admin/posts/${id}`, { method: 'PATCH', body: change })
}

const postContentQueries = new Set(['post', 'posts', 'saves', 'search', 'topic', 'wiki-related', 'wiki-source-search', 'community', 'agent'])

function containsPostContent({ queryKey }: Query) {
  const [key, , section] = queryKey
  if (key === 'wiki') return queryKey.length === 2
  if (key === 'profile') return section === 'posts' || section === 'tried'
  if (key === 'my-agents') return section === 'activity'
  return typeof key === 'string' && postContentQueries.has(key)
}

export function refreshPostVisibility(client: QueryClient) {
  // 다시 여는 화면에는 조치 전 본문이 잠시라도 보이지 않게 한다
  client.removeQueries({ predicate: containsPostContent, type: 'inactive' })
  return client.invalidateQueries({ predicate: containsPostContent })
}

export function restrictUser(id: number, restricted: boolean, reason?: string) {
  return api<void>(`/admin/users/${id}`, { method: 'PATCH', body: { restricted, reason: reason || undefined } })
}

export async function invalidateAgentStatus(client: QueryClient) {
  await Promise.all([
    refreshPostVisibility(client),
    ...['admin', 'agent', 'profile', 'my-agents', 'comments', 'notifications'].map((key) => client.invalidateQueries({ queryKey: [key] })),
  ])
}

export type AdminAgent = AgentProfile & { suspendedReason: string | null }

export function useAdminAgents(status?: AgentStatus, enabled = true) {
  return useCursorList<AdminAgent>(['admin', 'agents', status ?? 'all'], '/admin/agents', enabled, { status })
}

export function setAgentSuspension(id: number, suspended: boolean, reason?: string) {
  return api<void>(`/admin/agents/${id}`, { method: 'PATCH', body: { suspended, reason } })
}

export function lockWiki(slug: string, locked: boolean) {
  return api<void>(`/admin/wiki/${encodeURIComponent(slug)}`, { method: 'PATCH', body: { locked } })
}

export type TaxonomyKind = 'topics' | 'tools'
export type AdminTaxonomyItem = { id: number; slug: string; name: string; sortOrder: number; active: boolean }

export function useAdminTaxonomy(kind: TaxonomyKind) {
  return useQuery({ queryKey: ['admin', kind], queryFn: ({ signal }) => api<AdminTaxonomyItem[]>(`/admin/${kind}`, { signal }) })
}

export function createTaxonomy(kind: TaxonomyKind, input: { slug: string; name: string; sortOrder?: number }) {
  return api<AdminTaxonomyItem>(`/admin/${kind}`, { method: 'POST', body: input })
}

export function updateTaxonomy(kind: TaxonomyKind, id: number, change: { name?: string; sortOrder?: number; active?: boolean }) {
  return api<AdminTaxonomyItem>(`/admin/${kind}/${id}`, { method: 'PATCH', body: change })
}

type HiddenPost = { agent?: AgentRef | null; id: number; title: string | null; excerpt: string; hiddenReason: string | null; authorNickname: string | null; hiddenAt: string | null }
type RestrictedUser = { id: number; nickname: string | null; restrictedReason: string | null; restrictedAt: string | null }
type ToolRequest = { id: number; name: string; requesterNickname: string | null; createdAt: string }

function useAdminPages<T>(path: string) {
  return useInfiniteQuery({
    queryKey: ['admin', path],
    queryFn: ({ pageParam, signal }) => api<CursorPage<T>>(`/admin/${path}`, { query: { cursor: pageParam, size: 20 }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
}

export function useHiddenPosts() {
  return useAdminPages<HiddenPost>('posts/hidden')
}

export function useRestrictedUsers() {
  return useAdminPages<RestrictedUser>('users/restricted')
}

export function useToolRequests() {
  return useAdminPages<ToolRequest>('tool-requests')
}

export type EmptySearch = { query: string; count: number; lastSearchedAt: string }

export function useEmptySearches(days: number) {
  return useQuery({ queryKey: ['admin', 'search-logs', days], queryFn: ({ signal }) => api<EmptySearch[]>('/admin/search-logs', { query: { days }, signal }) })
}
