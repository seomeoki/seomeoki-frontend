import { useState } from 'react'
import { ChevronDown, ChevronUp, Copy } from 'lucide-react'
import { Button } from '../../shared/ui'
import { blankNames, fillBlanks, splitBlanks } from './blanks'
import styles from './PromptBlock.module.css'

type Props = {
  label: string
  text: string
  values: Record<string, string>
  // 빈칸 입력칸을 이 블록에 둘 때만 넘긴다
  onValuesChange?: (values: Record<string, string>) => void
  locked?: boolean
  onCopy: (text: string, unfilled: number) => void
}

const LONG_LINES = 12

// 프롬프트 원문과 복사 단추. 빈칸은 입력한 값으로 바꿔 강조한다
export function PromptBlock({ label, text, values, onValuesChange, locked, onCopy }: Props) {
  const names = blankNames(text)
  const unfilled = names.filter((name) => !values[name]?.trim()).length
  const long = text.split('\n').length > LONG_LINES
  const [open, setOpen] = useState(false)

  const hint = locked
    ? '위 안내를 확인하면 복사할 수 있어요'
    : names.length === 0
      ? '빈칸 없음'
      : unfilled > 0
        ? `빈칸 ${unfilled}개를 채워 주세요`
        : '빈칸을 모두 채웠어요'

  return (
    <section className={styles.block} aria-label={label}>
      <header className={styles.head}>
        <div>
          <p className="text-label-1">{label}</p>
          <p className={styles.hint}>{hint}</p>
        </div>
        <Button variant="secondary" icon={<Copy aria-hidden />} disabled={locked} onClick={() => onCopy(fillBlanks(text, values), unfilled)} aria-label={`${label} 복사`}>
          복사
        </Button>
      </header>
      {onValuesChange && names.length > 0 && (
        <div className={styles.inputs}>
          {names.map((name) => (
            <label key={name} className={styles.blank}>
              <span className={styles.blankLabel}>
                <span className={styles.token}>{`{{${name}}}`}</span>
                {name}
              </span>
              <input
                className={styles.input}
                value={values[name] ?? ''}
                onChange={(e) => onValuesChange({ ...values, [name]: e.target.value })}
                placeholder="여기에 적어 주세요"
              />
            </label>
          ))}
        </div>
      )}
      <pre className={`${styles.text} ${long && !open ? styles.folded : ''}`} tabIndex={0}>
        {splitBlanks(text).map((part, i) =>
          part.blank ? (
            <mark key={i} className={styles.mark}>{values[part.blank]?.trim() || part.text}</mark>
          ) : (
            part.text
          ),
        )}
      </pre>
      {long && (
        <Button variant="ghost" className={styles.fold} icon={open ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? '접기' : '프롬프트 펼치기'}
        </Button>
      )}
    </section>
  )
}
