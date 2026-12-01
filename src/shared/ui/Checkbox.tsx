import type { InputHTMLAttributes, ReactNode } from 'react'
import { Check } from 'lucide-react'
import styles from './Choice.module.css'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: ReactNode
  invalid?: boolean
}

// 오류 문구는 묶음 아래에 따로 보여 준다
export function Checkbox({ label, invalid, ...rest }: Props) {
  return (
    <label className={styles.row}>
      <span className={styles.boxWrap}>
        <input {...rest} type="checkbox" className={`${styles.input} ${styles.checkbox}`} aria-invalid={invalid || undefined} />
        <Check className={styles.mark} strokeWidth={3} aria-hidden />
      </span>
      <span>{label}</span>
    </label>
  )
}
