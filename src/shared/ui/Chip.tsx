import type { ButtonHTMLAttributes } from 'react'
import { Check } from 'lucide-react'
import styles from './Chip.module.css'

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
  selected: boolean
}

// 눌러서 고르는 칩. 고른 상태는 색과 체크 표시, aria-pressed로 함께 알린다
export function Chip({ selected, className, children, ...rest }: Props) {
  return (
    <button {...rest} type="button" aria-pressed={selected} className={className ? `${styles.chip} ${className}` : styles.chip}>
      {selected && <Check aria-hidden />}
      {children}
    </button>
  )
}
