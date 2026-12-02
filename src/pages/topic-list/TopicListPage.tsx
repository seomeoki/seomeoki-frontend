import { ChevronRight, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { topicDescription, useTopics } from '../../features/topic/api'
import { Button } from '../../shared/ui'
import styles from './TopicListPage.module.css'

export default function TopicListPage() {
  const topics = useTopics()
  return (
    <section className={styles.page}>
      <title>주제 | 써머키</title>
      <h1 className="text-title-2">주제</h1>
      <p className={styles.lead}>도구 이름보다 하고 싶은 일로 골라 보세요</p>
      {topics.isPending ? (
        <div aria-busy="true">
          <p className="visually-hidden" role="status">주제를 불러오는 중이에요</p>
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className={styles.skeleton} aria-hidden />)}
        </div>
      ) : topics.isError ? (
        <div className={styles.state} role="alert">
          <TriangleAlert aria-hidden />
          <p className="text-headline">주제를 불러오지 못했어요</p>
          <p className={styles.lead}>{topics.error.message}</p>
          <Button variant="secondary" onClick={() => topics.refetch()}>다시 시도</Button>
        </div>
      ) : (
        <ul className={styles.list}>
          {topics.data.map((topic) => (
            <li key={topic.id}>
              <Link to={`/topics/${encodeURIComponent(topic.slug)}`} className={styles.row}>
                <span className={styles.text}>
                  <span className={styles.name}>{topic.name}</span>
                  {topicDescription[topic.slug] && <span className={styles.description}>{topicDescription[topic.slug]}</span>}
                </span>
                <ChevronRight aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
