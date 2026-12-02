export type TocItem = { id: string; text: string; depth: number }

// Markdown의 1에서 3단계 제목을 순서대로 뽑는다. 코드 블록 안은 건너뛴다
// Markdown 구성 요소의 anchorHeadings가 같은 순서로 section-순번 id를 붙인다
export function extractToc(body: string): TocItem[] {
  const items: TocItem[] = []
  let fence = false
  for (const line of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    if (fence) continue
    const match = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line)
    if (match) items.push({ id: `section-${items.length}`, text: match[2].replace(/[*_`~[\]]/g, ''), depth: match[1].length })
  }
  return items
}
