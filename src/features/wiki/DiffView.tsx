import type { DiffLine } from './diff'
import styles from './DiffView.module.css'

// 바뀐 줄은 색과 함께 더한 줄, 지운 줄이라는 글자로도 구분한다. 바뀌지 않은 긴 구간은 접는다
export function DiffView({ lines, context = 2 }: { lines: DiffLine[]; context?: number }) {
  const changed = lines.map((l) => l.kind !== 'same')
  const near = (i: number) => changed.slice(Math.max(0, i - context), i + context + 1).some(Boolean)
  const rows: (DiffLine | { kind: 'gap'; count: number })[] = []
  lines.forEach((line, i) => {
    if (line.kind !== 'same' || near(i)) return rows.push(line)
    const last = rows[rows.length - 1]
    if (last?.kind === 'gap') last.count++
    else rows.push({ kind: 'gap', count: 1 })
  })
  if (!changed.some(Boolean)) return <p className={styles.none}>바뀐 줄이 없어요</p>
  return (
    <ol className={styles.diff}>
      {rows.map((row, i) =>
        row.kind === 'gap' ? (
          <li key={i} className={styles.gap}>바뀌지 않은 줄 {row.count}개</li>
        ) : (
          <li key={i} className={styles[row.kind]}>
            {row.kind !== 'same' && (
              <span className={styles.mark}>
                <span aria-hidden>{row.kind === 'add' ? '+' : '-'}</span>
                {row.kind === 'add' ? '추가된 줄' : '삭제된 줄'}
              </span>
            )}
            <span className={styles.text}>{row.text || ' '}</span>
          </li>
        ),
      )}
    </ol>
  )
}
