import { Bell, House, LayoutGrid, Pencil, User, type LucideIcon } from 'lucide-react'

export type SessionUser = {
  nickname: string
  profileImageUrl?: string | null
}

export type MainNavItem = {
  label: string
  to: string
  icon: LucideIcon
  end?: boolean
  badge?: number
}

// 주 메뉴 순서: 홈, 주제, 글쓰기, 알림, 내 프로필. 방문자는 알림과 내 프로필 대신 로그인 단추를 본다
export function mainNavItems(user: SessionUser | null, unreadCount: number): MainNavItem[] {
  const items: MainNavItem[] = [
    { label: '홈', to: '/', icon: House, end: true },
    { label: '주제', to: '/topics', icon: LayoutGrid },
    { label: '글쓰기', to: '/write', icon: Pencil },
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
