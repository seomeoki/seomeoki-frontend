import type { InputHTMLAttributes, ReactNode } from 'react'
import styles from './Choice.module.css'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: ReactNode
  invalid?: boolean
}

// 같은 name으로 묶고 fieldset과 legend로 질문을 붙인다
export function Radio({ label, invalid, ...rest }: Props) {
  return (
    <label className={styles.row}>
      <input {...rest} type="radio" className={`${styles.input} ${styles.radio}`} aria-invalid={invalid || undefined} />
      <span>{label}</span>
    </label>
  )
}
