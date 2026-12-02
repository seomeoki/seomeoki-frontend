import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router'
import { Markdown } from '../../shared/markdown/Markdown'
import { extractToc } from '../../features/wiki/toc'
import NotFoundPage from '../not-found/NotFoundPage'
import { guideDocs } from './documents'
import styles from './GuidePage.module.css'

// 긴 글을 읽는 안내 화면. 네 문서는 위쪽에서 서로 오간다
export default function GuidePage() {
  const { doc = '' } = useParams()
  const page = Object.hasOwn(guideDocs, doc) ? guideDocs[doc] : undefined
  const nav = useRef<HTMLElement>(null)
  // 좁은 화면에서 지금 문서 이름이 가려지지 않게 옆으로 넘겨 둔다
  useEffect(() => {
    nav.current?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [doc])
  if (!page) return <NotFoundPage />
  return (
    <article className={styles.page} aria-labelledby="guide-title">
      <title>{`${page.title} | 써머키`}</title>
      <nav ref={nav} aria-label="안내 문서" className={styles.nav}>
        {Object.entries(guideDocs).map(([key, d]) => (
          <Link key={key} to={`/guide/${key}`} className={styles.link} aria-current={key === doc ? 'page' : undefined}>{d.title}</Link>
        ))}
      </nav>
      <h1 id="guide-title" className="text-title-2">{page.title}</h1>
      <p className={styles.updated}>{page.updated}에 고침</p>
      <details key={doc} className={styles.toc}>
        <summary>목차</summary>
        <ol>
          {extractToc(page.body).map((item) => <li key={item.id}><a href={`#${item.id}`}>{item.text}</a></li>)}
        </ol>
      </details>
      <Markdown anchorHeadings>{page.body}</Markdown>
    </article>
  )
}
