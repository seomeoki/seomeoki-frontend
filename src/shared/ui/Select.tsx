import { useId, type SelectHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import { FieldHelper } from './FieldHelper'
import fieldStyles from './Field.module.css'
import styles from './Select.module.css'

export type SelectOption = { value: string; label: string }

type Props = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> & {
  label: string
  options: SelectOption[]
  placeholder?: string
  helper?: string
  error?: string
}

// 브라우저 기본 선택 상자를 써서 키보드와 화면 낭독기 동작을 그대로 얻는다
export function Select({ label, options, placeholder, helper, error, id, ...rest }: Props) {
  const autoId = useId()
  const selectId = id ?? autoId
  const helperId = `${selectId}-helper`
  const props = placeholder && rest.value === undefined && rest.defaultValue === undefined ? { defaultValue: '', ...rest } : rest
  return (
    <div className={fieldStyles.field}>
      <label className={fieldStyles.label} htmlFor={selectId}>{label}</label>
      <div className={styles.wrap}>
        <select
          {...props}
          id={selectId}
          className={`${fieldStyles.control} ${fieldStyles.large} ${fieldStyles.ring} ${styles.select}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={helper || error ? helperId : undefined}
        >
          {placeholder && <option value="" disabled>{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        <ChevronDown className={styles.chevron} aria-hidden />
      </div>
      <FieldHelper id={helperId} helper={helper} error={error} />
    </div>
  )
}
