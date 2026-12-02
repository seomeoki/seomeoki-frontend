import type { ReactNode } from 'react'
import { Check, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { Tag } from '../../shared/ui'
import type { TaxonomyItem } from '../topic/api'
import type { TriedRecord } from './api'
import { AuthorLine } from './AuthorLine'
import styles from './TriedRecordRow.module.css'

const dateFormat = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' })

type Props = {
  // 레시피 상세에서는 레시피 id와 제목 없이 쓴다
  record: Omit<TriedRecord, 'recipeId' | 'recipeTitle'> & Partial<Pick<TriedRecord, 'recipeId' | 'recipeTitle'>>
  tools?: TaxonomyItem[]
  actions?: ReactNode
}

// 프로필과 레시피 상세의 써봤어요 기록 한 줄. 성공과 안 됨은 색과 아이콘, 문구로 함께 구분한다
export function TriedRecordRow({ record, tools, actions }: Props) {
  const tool = tools?.find((t) => t.id === record.toolId)
  return (
    <li className={styles.row} id={`tried-${record.id}`}>
      <div className={styles.head}>
        <AuthorLine author={record.author} meta={dateFormat.format(new Date(record.createdAt))} />
        {record.success ? (
          <Tag kind="success" icon={<Check aria-hidden />}>됐어요</Tag>
        ) : (
          <Tag kind="error" icon={<TriangleAlert aria-hidden />}>안 됐어요</Tag>
        )}
        {actions}
      </div>
      {record.recipeId !== undefined && <Link to={`/posts/${record.recipeId}#tried`} className={styles.recipe}>{record.recipeTitle ?? '삭제된 레시피'}</Link>}
      {tool && (
        <p className={styles.tool}>
          사용한 도구 <Tag kind="neutral">{tool.name}</Tag>
        </p>
      )}
      {record.note && <p className={styles.note}>{record.note}</p>}
      {record.imageUrl && <img className={styles.image} src={record.imageUrl} alt="써봤어요 결과 이미지" loading="lazy" />}
    </li>
  )
}
