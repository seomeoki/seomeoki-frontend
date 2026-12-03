import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api, type CursorPage } from '../../shared/api'
import type { Author, PostSummary, PostType } from '../post/types'

export type WikiKind = 'TOOL' | 'FEATURE' | 'CONCEPT' | 'METHODOLOGY' | 'TERM'

export const wikiKindLabel: Record<WikiKind, string> = {
  TOOL: '도구',
  FEATURE: '기능',
  CONCEPT: '개념',
  METHODOLOGY: '방법론',
  TERM: '용어',
}
export const WIKI_KINDS = Object.keys(wikiKindLabel) as WikiKind[]

export type WikiSummary = { id: number; slug: string; title: string; kind: WikiKind; revisionNo: number; updatedAt: string }

// 근거 글이 숨김이나 삭제되면 deleted가 true이고 제목이 비어 있다
export type WikiSource = { postId: number; type: PostType; title: string | null; deleted: boolean }

export type WikiDocument = {
  id: number
  slug: string
  title: string
  kind: WikiKind
  locked: boolean
  revisionNo: number
  body: string
  lastEditor: Author | null
  updatedAt: string
  sources: WikiSource[]
}

// 목록에서는 body가 null
export type Revision = {
  id: number
  slug: string
  title: string
  revisionNo: number
  body: string | null
  editor: Author | null
  summary: string | null
  revertedFrom: number | null
  createdAt: string
}

// API 명세의 제한
export const WIKI_TITLE_MAX = 100
export const WIKI_BODY_MAX = 50000
export const WIKI_SUMMARY_MAX = 80
export const WIKI_TITLE_RULE = /^[가-힣A-Za-z0-9 ._+-]+$/

const RECHECK_DAYS = 90

// 마지막으로 고친 지 90일이 지나면 다시 확인이 필요한 문서로 본다
export const needsRecheck = (updatedAt: string, now = Date.now()) =>
  now - new Date(updatedAt).getTime() > RECHECK_DAYS * 24 * 60 * 60 * 1000

// 서버와 같은 규칙으로 제목에서 주소를 만든다
export const toSlug = (title: string) => title.trim().replace(/\s+/g, '-').toLowerCase()

export const wikiPath = (slug: string) => `/wiki/${encodeURIComponent(slug)}`
const apiPath = (slug: string) => `/wiki/${encodeURIComponent(slug)}`

export const wikiKey = (slug: string) => ['wiki', slug] as const

export function usePostWiki(postId: number) {
  return useQuery({
    queryKey: ['post-wiki', postId],
    queryFn: ({ signal }) => api<WikiSummary[]>(`/posts/${postId}/wiki`, { signal }),
    staleTime: 0,
  })
}

function useCursor<T>(key: readonly unknown[], path: string, query: Record<string, string | undefined> = {}, size = 20) {
  return useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam, signal }) => api<CursorPage<T>>(path, { query: { ...query, cursor: pageParam, size }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
}

export const useWikiList = (kind?: WikiKind, size = 20) => useCursor<WikiSummary>(['wiki', 'list', kind ?? 'ALL', size], '/wiki', { kind }, size)
export const useWikiRecent = (size = 20) => useCursor<Revision>(['wiki', 'recent', size], '/wiki/recent', {}, size)
export const useRevisions = (slug: string) => useCursor<Revision>(['wiki', slug, 'revisions'], `${apiPath(slug)}/revisions`)

export function useWikiDoc(slug: string) {
  return useQuery({ queryKey: wikiKey(slug), queryFn: ({ signal }) => api<WikiDocument>(apiPath(slug), { signal }), enabled: slug !== '' })
}

export function useWikiRelatedPosts(slug: string) {
  return useQuery({
    queryKey: [...wikiKey(slug), 'related-posts'],
    queryFn: ({ signal }) => api<PostSummary[]>(`${apiPath(slug)}/related-posts`, { signal }),
  })
}

export function fetchRevision(slug: string, no: number) {
  return api<Revision>(`${apiPath(slug)}/revisions/${no}`)
}

export function useRevision(slug: string, no: number | null) {
  return useQuery({
    queryKey: ['wiki', slug, 'revision', no],
    queryFn: ({ signal }) => api<Revision>(`${apiPath(slug)}/revisions/${no}`, { signal }),
    enabled: no !== null && no > 0,
    staleTime: Infinity,
  })
}

export type WikiCreateInput = { title: string; kind: WikiKind; body: string; summary?: string; confirm?: boolean }

export function createWiki(input: WikiCreateInput) {
  return api<WikiDocument>('/wiki', { method: 'POST', body: input })
}

export type WikiEditInput = { body: string; summary?: string; baseRevisionNo: number; confirm?: boolean }

export function editWiki(slug: string, input: WikiEditInput) {
  return api<WikiDocument>(apiPath(slug), { method: 'PUT', body: input })
}

export function revertWiki(slug: string, revisionNo: number, baseRevisionNo: number) {
  return api<WikiDocument>(`${apiPath(slug)}/revert`, { method: 'POST', body: { revisionNo, baseRevisionNo } })
}

export function setSource(slug: string, postId: number, linked: boolean) {
  return api<void>(`${apiPath(slug)}/sources/${postId}`, { method: linked ? 'PUT' : 'DELETE' })
}

// 수정 이력 줄의 편집자 이름. 탈퇴한 회원은 익명으로 보인다
export const editorName = (editor: { nickname: string | null; withdrawn: boolean } | null) =>
  editor?.nickname ?? (editor?.withdrawn ? '익명 기여자' : '이름 없는 회원')

export const fullDate = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`
}
