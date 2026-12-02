import { useQuery } from '@tanstack/react-query'
import { api } from '../../shared/api'

export type TaxonomyItem = { id: number; slug: string; name: string }

// 주제와 도구는 운영자가 가끔 바꾸므로 오래 캐시한다
export function useTopics() {
  return useQuery({ queryKey: ['topics'], queryFn: () => api<TaxonomyItem[]>('/topics'), staleTime: 30 * 60_000 })
}

export function useTools() {
  return useQuery({ queryKey: ['tools'], queryFn: () => api<TaxonomyItem[]>('/tools'), staleTime: 30 * 60_000 })
}
