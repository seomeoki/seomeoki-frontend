import { useQuery } from '@tanstack/react-query'
import { api } from '../../shared/api'
import type { Author, PostSummary } from '../post/types'

export type TaxonomyItem = { id: number; slug: string; name: string }

// 주제와 도구는 운영자가 가끔 바꾸므로 오래 캐시한다
export function useTopics(enabled = true) {
  return useQuery({ queryKey: ['topics'], queryFn: () => api<TaxonomyItem[]>('/topics'), enabled, staleTime: 30 * 60_000 })
}

export function useTools() {
  return useQuery({ queryKey: ['tools'], queryFn: () => api<TaxonomyItem[]>('/tools'), staleTime: 30 * 60_000 })
}

// 주제 카드의 한 줄 설명. 서버 응답에 없어 디자인 문구를 slug로 붙이고, 새 주제는 설명 없이 보여 준다
export const topicDescription: Record<string, string> = {
  study: '요약, 예상 문제 만들기, 개념 설명',
  writing: '보고서 초안, 자기소개서 다듬기, 맞춤법',
  research: '논문 찾기, 출처 확인, 비교 정리',
  data: '엑셀 수식, 표 정리, 그래프 만들기',
  planning: '아이디어 정리, 요구사항 쓰기, 일정 짜기',
  design: '문구 다듬기, 화면 피드백, 이미지 만들기',
  development: '코드 리뷰, 디버깅, 테스트 작성',
  automation: '메일 분류, 회의록 정리, 반복 작업 줄이기',
  'daily-life': '여행 계획, 장보기 목록, 운동 기록',
}

// 백엔드 GET /topics/{slug} 응답
export type TopicSpace = {
  topic: TaxonomyItem
  popularRecipes: PostSummary[]
  activePeople: { user: Author; postCount: number }[]
  unansweredQuestions: PostSummary[]
  // 위키와 주제를 잇는 기준이 정해지기 전이라 지금은 늘 비어 있다
  wikiDocuments: { slug?: string; title?: string }[]
}

export function useTopicSpace(slug: string) {
  return useQuery({ queryKey: ['topic', slug], queryFn: () => api<TopicSpace>(`/topics/${encodeURIComponent(slug)}`) })
}
