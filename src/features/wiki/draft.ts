import type { WikiKind } from './api'

export type WikiFields = { title: string; kind: WikiKind | null; body: string; summary: string }
export type WikiDraft = { savedAt: string; fields: WikiFields; baseRevisionNo?: number }

// 새 문서는 하나, 편집은 문서마다 하나씩 이 기기에 둔다
export const draftKey = (slug?: string) => (slug ? `seomeoki.wiki.edit.${slug}` : 'seomeoki.wiki.new')

export function saveWikiDraft(key: string, draft: Omit<WikiDraft, 'savedAt'>) {
  try {
    const savedAt = new Date().toISOString()
    localStorage.setItem(key, JSON.stringify({ ...draft, savedAt }))
    return savedAt
  } catch {
    return null
  }
}

export function readWikiDraft(key: string): WikiDraft | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as WikiDraft) : null
  } catch {
    return null
  }
}

export function clearWikiDraft(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    // 저장소를 못 쓰는 브라우저는 지울 것도 없다
  }
}
