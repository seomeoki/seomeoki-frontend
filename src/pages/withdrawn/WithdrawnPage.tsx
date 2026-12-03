import { Check } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { buttonClass } from '../../shared/ui'
import styles from '../error/ErrorScreen.module.css'

// 탈퇴를 마친 뒤의 화면. 고른 글 처리 방식에 맞춰 안내한다
export default function WithdrawnPage() {
  const handling = (useLocation().state as { handling?: string } | null)?.handling
  const posts = handling === 'DELETE' ? '쓴 글은 삭제했어요.' : handling === 'ANONYMIZE' ? '쓴 글은 익명으로 남았어요.' : ''
  return (
    <section className={styles.page} role="status">
      <title>탈퇴가 끝났어요 | 써머키</title>
      <span className={styles.icon}><Check aria-hidden /></span>
      <h1 className="text-title-2">탈퇴가 끝났어요</h1>
      <p className={styles.description}>{posts} 그동안 써머키에서 경험을 나눠 줘서 고마웠어요.</p>
      <div className={styles.actions}>
        <Link to="/" className={buttonClass('secondary')}>홈으로 가기</Link>
      </div>
    </section>
  )
}
