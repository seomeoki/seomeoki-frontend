import { boards } from './boards'
import type { CommunityBoard } from '../post/types'

export type CommunityForm = { board: CommunityBoard | null; title: string; body: string; imageUrls: string[] }
export type CommunityDraft = { form: CommunityForm; savedAt: string }

const key = (memberId: number) => `seomeoki.member.${memberId}.draft.COMMUNITY`

export function readCommunityDraft(memberId: number): CommunityDraft | null {
  try {
    const raw = localStorage.getItem(key(memberId))
    if (!raw) return null
    const draft = JSON.parse(raw) as CommunityDraft
    const form = draft.form
    if (!form || (form.board !== null && !boards.some((board) => board.value === form.board)) ||
      typeof form.title !== 'string' || typeof form.body !== 'string' ||
      !Array.isArray(form.imageUrls) || !form.imageUrls.every((url) => typeof url === 'string') ||
      typeof draft.savedAt !== 'string' || !Number.isFinite(Date.parse(draft.savedAt))) return null
    return draft
  } catch {
    return null
  }
}

export function storeCommunityDraft(memberId: number, draft: CommunityDraft | null) {
  try {
    if (draft) localStorage.setItem(key(memberId), JSON.stringify(draft))
    else localStorage.removeItem(key(memberId))
    return true
  } catch {
    return false
  }
}
