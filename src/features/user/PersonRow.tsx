import { Link } from 'react-router'
import { Avatar } from '../../shared/ui'
import { FollowButton } from './FollowButton'
import styles from './PersonRow.module.css'

type Props = {
  person: { nickname: string; bio: string | null; profileImageUrl: string | null; following: boolean }
}

// 사람 목록의 한 줄. 사진, 닉네임, 소개 한 줄과 팔로우 단추
export function PersonRow({ person }: Props) {
  return (
    <li className={styles.row}>
      <Avatar nickname={person.nickname} src={person.profileImageUrl} size={40} />
      <div className={styles.text}>
        <Link to={`/users/${encodeURIComponent(person.nickname)}`} className={styles.name}>{person.nickname}</Link>
        {person.bio && <p className={styles.bio}>{person.bio}</p>}
      </div>
      <FollowButton nickname={person.nickname} following={person.following} />
    </li>
  )
}

export function PersonList({ children }: { children: React.ReactNode }) {
  return <ul className={styles.list}>{children}</ul>
}
