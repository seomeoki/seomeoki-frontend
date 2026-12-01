import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import styles from './Button.module.css'
import { buttonClass, type ButtonVariant } from './classes'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  icon?: ReactNode
  loading?: boolean
}

export function Button({ variant = 'primary', icon, loading = false, disabled, className, children, type = 'button', ...rest }: Props) {
  return (
    <button
      {...rest}
      type={type}
      className={className ? `${buttonClass(variant)} ${className}` : buttonClass(variant)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading ? <LoaderCircle className={styles.spinner} aria-hidden /> : icon}
      {children}
    </button>
  )
}
