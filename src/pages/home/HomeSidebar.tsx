import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { usePostList } from '../../features/post'
import { PersonList, PersonRow, useRecommendedPeople } from '../../features/user'
import { timeAgo } from '../../shared/lib/time'
import { Button } from '../../shared/ui'
import styles from './HomePage.module.css'

const limit = 3

export function HomeSidebar({ showAllPeople }: { showAllPeople: boolean }) {
  const questions = usePostList({ feed: 'all', sort: 'latest', type: 'QUESTION', unanswered: true, size: limit })
  const people = useRecommendedPeople()
  const questionsList = questions.data?.pages[0]?.items ?? []
  const peopleList = (showAllPeople ? people.data : people.data?.slice(0, limit)) ?? []

  return (
    <aside className={styles.sidebar} aria-label="홈 모아 보기">
      <SidebarSection title="답변을 기다리는 질문" pending={questions.isPending} failed={questions.isError}
        retry={() => questions.refetch()} emptyText="답변을 기다리는 질문이 없어요">
        {questionsList.length > 0 && (
          <ul className={styles.list}>
            {questionsList.map((post) => (
              <li key={post.id} className={styles.question}>
                <Link to={`/posts/${post.id}`}>{post.title}</Link>
                <span>{timeAgo(post.createdAt)}, 답변 {post.commentCount}</span>
              </li>
            ))}
          </ul>
        )}
      </SidebarSection>
      <SidebarSection title="활발한 사람" pending={people.isPending} failed={people.isError}
        retry={() => people.refetch()} emptyText="아직 추천할 사람이 없어요">
        {peopleList.length > 0 && (
          <PersonList>
            {peopleList.map((person) => (
              <PersonRow key={person.user.id ?? person.user.nickname} person={person} />
            ))}
          </PersonList>
        )}
      </SidebarSection>
    </aside>
  )
}

type SectionProps = {
  title: string
  pending: boolean
  failed: boolean
  retry: () => void
  emptyText: string
  children: ReactNode
}

function SidebarSection({ title, pending, failed, retry, emptyText, children }: SectionProps) {
  return (
    <section aria-label={title}>
      <h2 className="text-headline">{title}</h2>
      {children || (pending ? <p role="status">불러오는 중이에요</p> : failed ? (
        <div>
          <p role="alert">목록을 불러오지 못했어요</p>
          <Button variant="ghost" onClick={retry}>다시 시도</Button>
        </div>
      ) : <p>{emptyText}</p>)}
    </section>
  )
}
