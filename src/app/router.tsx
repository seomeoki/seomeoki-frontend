import { createBrowserRouter, type RouteObject } from 'react-router'
import { communityEnabled } from '../features/community/boards'
import NotFoundPage from '../pages/not-found/NotFoundPage'
import { AppLayout } from './layout/AppLayout'
import { RouteError } from './RouteError'

type PageModule = { default: React.ComponentType }

// 화면마다 코드를 나눠 처음 들어간 화면만 불러온다
const page = (load: () => Promise<PageModule>): Pick<RouteObject, 'lazy'> => ({
  lazy: async () => ({ Component: (await load()).default }),
})

// 프론트엔드 설계 4장의 주소
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { index: true, ...page(() => import('../pages/home/HomePage')) },
          { path: 'topics', ...page(() => import('../pages/topic-list/TopicListPage')) },
          { path: 'community', ...page(() => import('../pages/community/CommunityPage')) },
          { path: 'community/write', ...page(() => import('../pages/community/CommunityWritePage')) },
          { path: 'community/posts/:id/edit', ...page(() => import('../pages/community/CommunityWritePage')) },
          { path: 'topics/:slug', ...page(() => import('../pages/topic/TopicPage')) },
          { path: 'posts/:id', ...page(() => import('../pages/post-detail/PostDetailPage')) },
          { path: 'community/posts/:id', ...page(() => import('../pages/post-detail/PostDetailPage')) },
          { path: 'posts/:id/edit', handle: 'member', ...page(() => import('../pages/post-edit/PostEditPage')) },
          { path: 'write', handle: 'member', ...page(() => import('../pages/post-write/PostWritePage')) },
          { path: 'users/:nickname', ...page(() => import('../pages/profile/ProfilePage')) },
          { path: 'agents/:name', ...page(() => import('../pages/profile/AgentProfilePage')) },
          { path: 'users/:nickname/followers', ...page(() => import('../pages/follows/FollowsPage')) },
          { path: 'users/:nickname/following', ...page(() => import('../pages/follows/FollowsPage')) },
          { path: 'notifications', handle: 'member', ...page(() => import('../pages/notifications/NotificationsPage')) },
          { path: 'search', ...page(() => import('../pages/search/SearchPage')) },
          { path: 'wiki', ...page(() => import('../pages/wiki-home/WikiHomePage')) },
          { path: 'wiki/new', handle: 'member', ...page(() => import('../pages/wiki-new/WikiNewPage')) },
          { path: 'wiki/:slug', ...page(() => import('../pages/wiki-doc/WikiDocPage')) },
          { path: 'wiki/:slug/edit', handle: 'member', ...page(() => import('../pages/wiki-edit/WikiEditPage')) },
          { path: 'wiki/:slug/history', ...page(() => import('../pages/wiki-history/WikiHistoryPage')) },
          { path: 'login', ...page(() => import('../pages/login/LoginPage')) },
          { path: 'onboarding', ...page(() => import('../pages/onboarding/OnboardingPage')) },
          { path: 'settings', handle: 'member', ...page(() => import('../pages/settings/SettingsPage')) },
          ...(communityEnabled() ? [{ path: 'settings/agents', handle: 'member', ...page(() => import('../pages/agents/MyAgentsPage')) }] : []),
          { path: 'admin', handle: 'member', ...page(() => import('../pages/admin/AdminPage')) },
          { path: 'admin/agents', handle: 'member', ...page(() => import('../pages/admin/AdminPage')) },
          { path: 'withdrawn', ...page(() => import('../pages/withdrawn/WithdrawnPage')) },
          { path: 'guide/previous/:doc', ...page(() => import('../pages/guide/GuidePage')) },
          { path: 'guide/:doc', ...page(() => import('../pages/guide/GuidePage')) },
          ...(import.meta.env.DEV ? [{ path: 'dev/ui', ...page(() => import('../pages/ui-preview/UiPreviewPage')) }] : []),
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]

export const createAppRouter = () => createBrowserRouter(routes)
