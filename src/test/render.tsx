import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router'
import { vi } from 'vitest'
import { ToastProvider } from '../shared/ui'

type Handler = (url: URL, init: RequestInit) => Response | Promise<Response | undefined> | undefined

// 경로별 응답을 정해 fetch를 바꾼다. 정하지 않은 요청은 404
export function mockApi(handler: Handler) {
  const fn = vi.fn(async (input: string, init: RequestInit = {}) => {
    const url = new URL(input, 'http://localhost')
    return (await handler(url, init)) ?? Response.json({ code: 'NOT_FOUND', message: '없음' }, { status: 404 })
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

export const unauthorized = () => Response.json({ code: 'UNAUTHORIZED', message: '로그인이 필요합니다' }, { status: 401 })

export function renderRoutes(routes: RouteObject[], path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>,
  )
  return { router, client }
}

export function renderWithRouter(ui: ReactNode, path = '/') {
  return renderRoutes([{ path: '*', element: ui }], path)
}
