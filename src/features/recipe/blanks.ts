// 프롬프트의 {{이름}} 빈칸. 이름 앞뒤 공백은 무시한다
const BLANK = /\{\{\s*([^{}]+?)\s*\}\}/g

// 여러 글에 나온 빈칸 이름을 처음 나온 순서대로 한 번씩 모은다
export function blankNames(...texts: string[]) {
  const names = new Set<string>()
  for (const text of texts) for (const match of text.matchAll(BLANK)) names.add(match[1])
  return [...names]
}

// 채운 값으로 바꾸고 비운 빈칸은 그대로 둔다
export function fillBlanks(text: string, values: Record<string, string>) {
  return text.replace(BLANK, (whole, name: string) => values[name]?.trim() || whole)
}

export type PromptPart = { text: string; blank?: string }

// 화면에 빈칸을 강조하려고 글과 빈칸을 나눈다
export function splitBlanks(text: string): PromptPart[] {
  const parts: PromptPart[] = []
  let last = 0
  for (const match of text.matchAll(BLANK)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index) })
    parts.push({ text: match[0], blank: match[1] })
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last) })
  return parts
}
