import { useEffect, useRef } from 'react'
import { Link, useMatch, useParams } from 'react-router'
import { Markdown } from '../../shared/markdown/Markdown'
import { extractToc } from '../../features/wiki/toc'
import NotFoundPage from '../not-found/NotFoundPage'
import { guideDocs } from './documents'
import { previousDocuments } from './previousDocuments'
import styles from './GuidePage.module.css'

export default function GuidePage() {
  const previous = Boolean(useMatch('/guide/previous/:doc'))
  const { doc = '' } = useParams()
  const documents = previous ? previousDocuments : guideDocs
  const page = Object.hasOwn(documents, doc) ? documents[doc] : undefined
  const nav = useRef<HTMLElement>(null)
  // 좁은 화면에서 지금 문서 이름이 가려지지 않게 옆으로 넘겨 둔다
  useEffect(() => {
    nav.current?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [doc, previous])
  if (!page) return <NotFoundPage />
  return (
    <article className={styles.page} aria-labelledby="guide-title">
      <title>{`${previous ? '이전 ' : ''}${page.title} | 써머키`}</title>
      <nav ref={nav} aria-label="안내 문서" className={styles.nav}>
        {Object.entries(guideDocs).map(([key, d]) => (
          <Link key={key} to={`/guide/${key}`} className={styles.link} aria-current={!previous && key === doc ? 'page' : undefined}>{d.title}</Link>
        ))}
      </nav>
      <h1 id="guide-title" className="text-title-2">{previous ? `이전 ${page.title}` : page.title}</h1>
      <p className={styles.updated}>{page.updated}에 고침</p>
      {previous && <Link to={`/guide/${doc === 'privacy-20261203' ? 'privacy' : doc}`}>현재 안내 보기</Link>}
      {previous && doc === 'privacy' && <Link to="/guide/previous/privacy-20261203">2026년 12월 3일 개인정보 처리방침 보기</Link>}
      {previous && doc === 'privacy-20261203' && <Link to="/guide/previous/privacy">2026년 12월 4일 개인정보 처리방침 보기</Link>}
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
