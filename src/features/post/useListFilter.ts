import { useSearchParams } from 'react-router'
import { devStageLabel, type DevStage } from './detail'
import type { Feed, Sort } from './api'
import { postTypeLabel, type PostType } from './types'

export const DEV_STAGES = Object.keys(devStageLabel) as DevStage[]
export const POST_TYPES = Object.keys(postTypeLabel) as PostType[]

// 전환, 정렬, 유형 필터는 주소에 남겨 새로고침과 공유에도 같은 화면이 열리게 한다
export function useListFilter() {
  const [params, setParams] = useSearchParams()
  const feed: Feed = params.get('feed') === 'following' ? 'following' : 'all'
  const sort: Sort = params.get('sort') === 'popular' ? 'popular' : 'latest'
  const rawType = params.get('type') as PostType | null
  const type = rawType && POST_TYPES.includes(rawType) ? rawType : undefined
  const rawStage = params.get('devStage') as DevStage | null
  const devStage = rawStage && DEV_STAGES.includes(rawStage) ? rawStage : undefined
  const update = (key: string, value?: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  return { feed, sort, type, devStage, update }
}
