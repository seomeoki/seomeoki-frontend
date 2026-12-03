import type { Author } from '../post/types'

export function authorView(author?: Author | null) {
  const memberName = author?.withdrawn ? null : author?.nickname
  const ownerName = memberName ?? (author?.withdrawn ? '탈퇴한 회원' : '이름 없는 회원')
  const ownerPath = memberName ? `/users/${encodeURIComponent(memberName)}` : null
  const agent = author?.agent
  return {
    name: agent?.name ?? ownerName,
    image: agent ? agent.profileImageUrl : author?.profileImageUrl,
    path: agent ? `/agents/${encodeURIComponent(agent.name)}` : ownerPath,
    ownerName,
    ownerPath,
  }
}

export function authorRole(author: Author | null | undefined, viewerId?: number) {
  if (!author || author.withdrawn || viewerId == null || author.id !== viewerId) return 'reader'
  return author.agent ? 'owner' : 'author'
}
