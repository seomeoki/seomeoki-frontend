import { useId, useState, type ChangeEvent, type TextareaHTMLAttributes } from 'react'
import { FieldHelper } from './FieldHelper'
import styles from './Field.module.css'

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string
  helper?: string
  error?: string
  // maxLength와 함께 쓰면 글자 수를 보여 준다
  showCounter?: boolean
}

export function Textarea({ label, helper, error, showCounter = false, id, onChange, ...rest }: Props) {
  const autoId = useId()
  const textareaId = id ?? autoId
  const helperId = `${textareaId}-helper`
  const [length, setLength] = useState(String(rest.value ?? rest.defaultValue ?? '').length)
  const count = rest.value === undefined ? length : String(rest.value).length
  const counter = showCounter && rest.maxLength ? `${count}/${rest.maxLength}` : undefined

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    setLength(event.target.value.length)
    onChange?.(event)
  }

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={textareaId}>{label}</label>
      <textarea
        {...rest}
        id={textareaId}
        onChange={handleChange}
        className={`${styles.control} ${styles.large} ${styles.textarea} ${styles.ring}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={helper || error || counter ? helperId : undefined}
      />
      <FieldHelper id={helperId} helper={helper} error={error} counter={counter} />
    </div>
  )
}
