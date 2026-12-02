import { Link } from 'react-router'
import { Avatar } from '../../shared/ui'
import type { Person } from './api'
import { FollowButton } from './FollowButton'
import styles from './PersonRow.module.css'

// 사람 목록의 한 줄. 사진, 닉네임, 소개 한 줄과 팔로우 단추. 닉네임이 없으면 링크와 단추를 빼고 보여 준다
export function PersonRow({ person }: { person: Person }) {
  const { nickname, profileImageUrl, withdrawn } = person.user
  const name = nickname ?? (withdrawn ? '탈퇴한 회원' : '이름 없는 회원')
  return (
    <li className={styles.row}>
      <Avatar nickname={name} src={profileImageUrl} size={40} />
      <div className={styles.text}>
        {nickname ? <Link to={`/users/${encodeURIComponent(nickname)}`} className={styles.name}>{nickname}</Link> : <span className={styles.name}>{name}</span>}
        {person.bio && <p className={styles.bio}>{person.bio}</p>}
      </div>
      {nickname && <FollowButton nickname={nickname} following={person.following} />}
    </li>
  )
}

export function PersonList({ children }: { children: React.ReactNode }) {
  return <ul className={styles.list}>{children}</ul>
}
