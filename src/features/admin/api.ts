import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api, type CursorPage } from '../../shared/api'
import type { ReportReason, ReportTarget } from '../post/detail'

export type ReportStatus = 'PENDING' | 'RESOLVED'
export type ReportAction = 'DISMISS' | 'REQUEST_EDIT' | 'HIDE' | 'DELETE' | 'RESTRICT_AUTHOR'

export type Report = {
  id: number
  targetType: ReportTarget
  targetId: number
  targetTitle: string | null
  targetSlug: string | null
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
  WIKI: ['REQUEST_EDIT', 'DISMISS'],
  USER: ['REQUEST_EDIT', 'RESTRICT_AUTHOR', 'DISMISS'],
}

export const targetLabel: Record<ReportTarget, string> = { POST: '글', COMMENT: '댓글', WIKI: '위키 문서', USER: '회원' }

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

export function restrictUser(id: number, restricted: boolean, reason?: string) {
  return api<void>(`/admin/users/${id}`, { method: 'PATCH', body: { restricted, reason: reason || undefined } })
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

// 회원이 보낸 도구 추가 요청. 백엔드 응답 형식이 아직 없어 배열과 커서 목록을 모두 받는다
export type ToolRequest = { id: number; name: string; requesterNickname?: string | null; createdAt?: string }

export function useToolRequests() {
  return useQuery({
    queryKey: ['admin', 'tool-requests'],
    queryFn: async ({ signal }) => {
      const data = await api<ToolRequest[] | CursorPage<ToolRequest>>('/admin/tool-requests', { signal })
      return Array.isArray(data) ? data : data.items
    },
    retry: false,
  })
}

export type EmptySearch = { query: string; count: number; lastSearchedAt: string }

export function useEmptySearches(days: number) {
  return useQuery({ queryKey: ['admin', 'search-logs', days], queryFn: ({ signal }) => api<EmptySearch[]>('/admin/search-logs', { query: { days }, signal }) })
}
