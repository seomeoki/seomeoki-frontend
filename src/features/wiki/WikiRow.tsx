import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { Tag } from '../../shared/ui'
import { wikiKindLabel, wikiPath, type WikiKind } from './api'
import styles from './Wiki.module.css'

type Props = { slug: string; title: string; kind?: WikiKind; meta: string }

// 위키 홈과 운영의 문서 한 줄
export function WikiRow({ slug, title, kind, meta }: Props) {
  return (
    <li>
      <Link to={wikiPath(slug)} className={styles.row}>
        <span className={styles.rowText}>
          <span className={styles.rowTitle}>
            {title}
            {kind && <Tag kind="neutral">{wikiKindLabel[kind]}</Tag>}
          </span>
          <span className={styles.small}>{meta}</span>
        </span>
        <ChevronRight aria-hidden />
      </Link>
    </li>
  )
}
