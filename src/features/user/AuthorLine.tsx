import { Link } from 'react-router'
import { Avatar } from '../../shared/ui'
import type { Author } from '../post/types'
import styles from './AuthorLine.module.css'

type Props = {
  author: Author
  meta?: string
}

// 글마다 누가 썼는지 먼저 보여 준다. 탈퇴한 작성자는 링크 없이 표시한다
export function AuthorLine({ author, meta }: Props) {
  const name = author.nickname ?? '탈퇴한 회원'
  return (
    <div className={styles.line}>
      <Avatar nickname={name} src={author.profileImageUrl} size={24} />
      {author.nickname ? (
        <Link to={`/users/${encodeURIComponent(author.nickname)}`} className={styles.name}>{name}</Link>
      ) : (
        <span className={styles.name}>{name}</span>
      )}
      {meta && <span className={styles.meta}>{meta}</span>}
    </div>
  )
}
