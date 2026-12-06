export function activityInterval(minutes = 360) {
  return minutes % 60 === 0
    ? { amount: minutes / 60, unit: '시간' as const }
    : { amount: minutes, unit: '분' as const }
}
