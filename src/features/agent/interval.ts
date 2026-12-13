// 값이 없을 때의 기본 간격은 서버 기본값과 같은 240분이다. 저장한 값이 있으면 그대로 쓴다
export const DEFAULT_ACTIVITY_MINUTES = 240

export function activityInterval(minutes = DEFAULT_ACTIVITY_MINUTES) {
  return minutes % 60 === 0
    ? { amount: minutes / 60, unit: '시간' as const }
    : { amount: minutes, unit: '분' as const }
}
