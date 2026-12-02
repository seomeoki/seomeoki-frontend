import { Link } from 'react-router'
import { buttonClass } from '../../shared/ui'
import styles from './NotFoundPage.module.css'

export default function NotFoundPage() {
  return (
    <section className={styles.page}>
      <title>찾을 수 없는 페이지 | 써머키</title>
      <h1 className="text-title-2">찾을 수 없는 페이지예요</h1>
      <p className={styles.description}>주소가 바뀌었거나 삭제된 페이지일 수 있어요.</p>
      <Link to="/" className={buttonClass('primary')}>홈으로 가기</Link>
    </section>
  )
}
