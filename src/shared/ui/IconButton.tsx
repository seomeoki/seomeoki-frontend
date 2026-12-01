import type { ButtonHTMLAttributes, ReactNode } from 'react'
import styles from './IconButton.module.css'

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  // 화면 낭독기가 읽는 이름
  label: string
  icon: ReactNode
  badge?: number
}

export function IconButton({ label, icon, badge, className, type = 'button', ...rest }: Props) {
  const showBadge = badge !== undefined && badge > 0
  return (
    <button
      {...rest}
      type={type}
      className={className ? `${styles.iconButton} ${className}` : styles.iconButton}
      aria-label={showBadge ? `${label}, 새 항목 ${badge}개` : label}
    >
      {icon}
      {showBadge && <span className={styles.badge} aria-hidden>{badge > 99 ? '99+' : badge}</span>}
    </button>
  )
}
