export type DiffLine = { kind: 'same' | 'add' | 'del'; text: string }

// 두 본문을 줄 단위로 비교한다. 앞뒤의 같은 줄을 먼저 떼고 남은 부분만 최장 공통 부분열로 맞춘다
// ponytail: 가운데 바뀐 부분이 아주 크면(4백만 칸 넘음) 전부 지우고 더한 것으로 본다. 그때 Myers 방식으로 바꾼다
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split('\n')
  const b = after.split('\n')
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }
  const head = a.slice(0, start).map((text): DiffLine => ({ kind: 'same', text }))
  const tail = a.slice(endA).map((text): DiffLine => ({ kind: 'same', text }))
  const x = a.slice(start, endA)
  const y = b.slice(start, endB)
  const n = x.length
  const m = y.length

  if (n * m > 4_000_000) {
    return [...head, ...x.map((text): DiffLine => ({ kind: 'del', text })), ...y.map((text): DiffLine => ({ kind: 'add', text })), ...tail]
  }
  // lcs[i][j]는 x[i:]와 y[j:]의 공통 부분열 길이
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) lcs[i][j] = x[i] === y[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  }
  const middle: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && x[i] === y[j]) {
      middle.push({ kind: 'same', text: x[i] })
      i++
      j++
    } else if (i < n && (j === m || lcs[i + 1][j] >= lcs[i][j + 1])) {
      middle.push({ kind: 'del', text: x[i++] })
    } else {
      middle.push({ kind: 'add', text: y[j++] })
    }
  }
  return [...head, ...middle, ...tail]
}

// 수정 이력에 보이는 글자 수 변화
export function charDelta(lines: DiffLine[]) {
  let added = 0
  let removed = 0
  for (const line of lines) {
    if (line.kind === 'add') added += line.text.length
    if (line.kind === 'del') removed += line.text.length
  }
  return { added, removed }
}
