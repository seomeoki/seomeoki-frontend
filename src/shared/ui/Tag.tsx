import type { ReactNode } from 'react'
import styles from './Tag.module.css'

// 주제는 topic, 도구와 난이도와 날짜는 neutral. 상태 색은 아이콘과 함께 쓴다
export type TagKind = 'topic' | 'neutral' | 'success' | 'warning' | 'error'

type Props = {
  kind?: TagKind
  icon?: ReactNode
  children: ReactNode
}

export function Tag({ kind = 'topic', icon, children }: Props) {
  return (
    <span className={`${styles.tag} ${styles[kind]}`}>
      {icon}
      {children}
    </span>
  )
}
