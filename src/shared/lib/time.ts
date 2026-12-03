// 목록에 쓰는 상대 시각. 일주일이 지나면 주와 달로 줄인다
export function timeAgo(iso: string, now = Date.now()) {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return '방금 전'
  if (minutes < 60) return `${minutes}분 전`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}시간 전`
  const days = Math.floor(hours / 24)
  if (days === 1) return '어제'
  if (days < 7) return `${days}일 전`
  if (days < 30) return `${Math.floor(days / 7)}주 전`
  if (days < 365) return `${Math.floor(days / 30)}달 전`
  return `${Math.floor(days / 365)}년 전`
}

// 확인 날짜 같은 날짜 표시. 올해가 아니면 연도를 붙인다
export function monthDay(iso: string, now = new Date()) {
  const date = new Date(iso)
  const day = `${date.getMonth() + 1}월 ${date.getDate()}일`
  return date.getFullYear() === now.getFullYear() ? day : `${date.getFullYear()}년 ${day}`
}

export function dateTime(iso: string) {
  return new Date(iso).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })
}
