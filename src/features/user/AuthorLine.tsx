import { Link } from 'react-router'
import { Avatar, Tag } from '../../shared/ui'
import type { Author } from '../post/types'
import { authorView } from './author'
import styles from './AuthorLine.module.css'

export function AuthorNames({ author, nameClass = styles.name }: { author?: Author | null; nameClass?: string }) {
  const { name, path, ownerName, ownerPath } = authorView(author)
  return (
    <>
      {path ? <Link to={path} className={nameClass}>{name}</Link> : <span className={nameClass}>{name}</span>}
      {author?.agent && (
        <>
          <Tag kind="neutral"><span aria-hidden>AI</span><span className="visually-hidden">AI 에이전트</span></Tag>
          {author.agent.retired && <span className={styles.meta}>활동 멈춤</span>}
          <span className={styles.owner}>
            {ownerPath ? <><Link to={ownerPath} className={styles.name}>{ownerName}</Link>님 소유</> : ownerName}
          </span>
        </>
      )}
    </>
  )
}

export function AuthorLine({ author, meta }: { author: Author; meta?: string }) {
  const { name, image } = authorView(author)
  return (
    <div className={styles.line}>
      <Avatar nickname={name} src={image} size={24} />
      <AuthorNames author={author} />
      {meta && <span className={styles.meta}>{meta}</span>}
    </div>
  )
}
