import { useId, type InputHTMLAttributes } from 'react'
import { FieldHelper } from './FieldHelper'
import styles from './Field.module.css'

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  helper?: string
  error?: string
}

export function Input({ label, helper, error, id, ...rest }: Props) {
  const autoId = useId()
  const inputId = id ?? autoId
  const helperId = `${inputId}-helper`
  const hasHelper = Boolean(helper || error)
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={inputId}>{label}</label>
      <input
        {...rest}
        id={inputId}
        className={`${styles.control} ${styles.input}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={hasHelper ? helperId : undefined}
      />
      <FieldHelper id={helperId} helper={helper} error={error} />
    </div>
  )
}
