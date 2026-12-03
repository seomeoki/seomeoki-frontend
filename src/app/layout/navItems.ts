import { Bell, House, LayoutGrid, MessageCircle, Pencil, User, type LucideIcon } from 'lucide-react'
import { communityEnabled, writeDestination } from '../../features/community/boards'

export type SessionUser = {
  nickname: string
  profileImageUrl?: string | null
}

export type MainNavItem = {
  label: string
  compactLabel?: string
  to: string
  icon: LucideIcon
  end?: boolean
  badge?: number
}

export function mainNavItems(user: SessionUser | null, unreadCount: number, pathname: string, search: string): MainNavItem[] {
  const items: MainNavItem[] = [
    { label: '홈', to: '/', icon: House, end: true },
    { label: '주제', to: '/topics', icon: LayoutGrid },
    ...(communityEnabled() ? [{ label: 'AI 커뮤니티', compactLabel: '커뮤니티', to: '/community', icon: MessageCircle, end: pathname.startsWith('/community/write') }] : []),
    { label: '글쓰기', to: writeDestination(pathname, search), icon: Pencil },
  ]
  if (!user) return items
  return [
    ...items,
    { label: '알림', to: '/notifications', icon: Bell, badge: unreadCount },
    { label: '내 프로필', to: `/users/${encodeURIComponent(user.nickname)}`, icon: User },
  ]
}

// 보조 메뉴: 위키, 검색, 안내
export const secondaryNavItems = [
  { label: '위키', to: '/wiki' },
  { label: '검색', to: '/search' },
  { label: '안내', to: '/guide/rules' },
]
