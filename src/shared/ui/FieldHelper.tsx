import { TriangleAlert } from 'lucide-react'
import styles from './Field.module.css'

type Props = {
  id: string
  helper?: string
  error?: string
  counter?: string
}

// 입력칸 아래 안내 문구. 오류는 색과 함께 아이콘과 문구로 알린다
export function FieldHelper({ id, helper, error, counter }: Props) {
  if (!helper && !error && !counter) return null
  return (
    <div id={id} className={error ? `${styles.helper} ${styles.error}` : styles.helper}>
      {error && <TriangleAlert aria-hidden />}
      <span>{error ?? helper}</span>
      {counter && <span className={styles.counter}>{counter}</span>}
    </div>
  )
}
