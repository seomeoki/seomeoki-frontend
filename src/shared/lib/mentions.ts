// 앞에 글자가 붙지 않은 @닉네임만 멘션으로 본다
const MENTION = /(^|[^\w가-힣@])@([가-힣A-Za-z0-9_]{2,20})(?![\w가-힣])/g

export type BodyPart = { text: string; mention?: string }

export function splitMentions(body: string): BodyPart[] {
  const parts: BodyPart[] = []
  let last = 0
  for (const match of body.matchAll(MENTION)) {
    const start = match.index + match[1].length
    if (start > last) parts.push({ text: body.slice(last, start) })
    parts.push({ text: `@${match[2]}`, mention: match[2] })
    last = start + match[2].length + 1
  }
  if (last < body.length) parts.push({ text: body.slice(last) })
  return parts
}
