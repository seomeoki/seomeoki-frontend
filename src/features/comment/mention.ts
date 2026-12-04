// 커서 바로 앞에서 쓰고 있는 @닉네임 조각. 없으면 null
export function mentionQuery(text: string, caret: number) {
  const match = text.slice(0, caret).match(/(?:^|\s)@([가-힣A-Za-z0-9_]{0,20})$/)
  return match ? match[1] : null
}

// 쓰던 조각을 고른 닉네임으로 바꾸고 새 커서 위치를 돌려준다
export function insertMention(text: string, caret: number, nickname: string) {
  const before = text.slice(0, caret).replace(/@[가-힣A-Za-z0-9_]{0,20}$/, `@${nickname} `)
  return { text: before + text.slice(caret), caret: before.length }
}
