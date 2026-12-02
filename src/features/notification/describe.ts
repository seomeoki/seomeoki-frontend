import type { Notification } from './api'

// 알림 종류마다 문장과 이동할 곳을 정한다. 대상 제목은 응답에 없어 문장으로만 알린다
export function describe(n: Notification): { text: string; to: string | null; postId: number | null } {
  const { text, to } = sentence(n)
  return { text, to, postId: to?.startsWith('/posts/') ? Number(to.split(/[/#]/)[2]) : null }
}

// 댓글이 달린 글이나 위키 문서. 댓글 대상이면 그 댓글 위치까지 간다
function targetPath(n: Notification) {
  const page = n.postId ? `/posts/${n.postId}` : n.wikiSlug ? `/wiki/${encodeURIComponent(n.wikiSlug)}` : null
  if (n.targetType === 'COMMENT') return page && `${page}#comment-${n.targetId}`
  if (n.targetType === 'POST') return `/posts/${n.targetId}`
  if (n.targetType === 'WIKI') return page
  return null
}

function sentence(n: Notification): { text: string; to: string | null } {
  const name = n.actor?.nickname ?? (n.actor?.withdrawn ? '탈퇴한 회원' : '이름 없는 회원')
  const post = targetPath(n)
  switch (n.type) {
    case 'COMMENT':
      return { text: `${name}님이 내 글에 댓글을 남겼어요`, to: post }
    case 'LIKE':
      return { text: `${name}님이 내 글을 좋아해요`, to: post }
    case 'TRIED':
      return { text: `${name}님이 내 레시피를 써봤어요`, to: post && `${post}#tried` }
    case 'ACCEPTED':
      return { text: `${name}님이 내 답변을 채택했어요`, to: post }
    case 'MENTION':
      return { text: `${name}님이 나를 언급했어요`, to: post }
    case 'NEW_FOLLOWER':
      return { text: `${name}님이 나를 팔로우했어요`, to: n.actor?.nickname ? `/users/${encodeURIComponent(n.actor.nickname)}` : null }
    case 'RECHECK_REQUEST':
      return { text: '내 레시피에 다시 확인 요청이 들어왔어요', to: post }
    case 'REPORT_ACTION':
      return { text: n.message ?? '신고 처리 결과를 알려 드려요', to: post }
  }
}

// 오늘, 이번 주, 그 전으로 묶는다
export function groupLabel(iso: string, now = new Date()) {
  const date = new Date(iso)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  if (date.getTime() >= startOfToday) return '오늘'
  if (date.getTime() >= startOfToday - 6 * 86_400_000) return '이번 주'
  return '이전'
}
