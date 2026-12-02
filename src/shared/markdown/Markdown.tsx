import { useState } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeSanitize from 'rehype-sanitize'
import { ConfirmModal } from '../ui'
import styles from './Markdown.module.css'

type Props = {
  children: string
  // 새 회원의 글은 링크 주소를 그대로 보이고 이동 전에 묻는다
  confirmLinks?: boolean
  // 목차에서 옮겨 갈 수 있게 제목에 section-순번 id를 붙인다
  anchorHeadings?: boolean
}

const external = (href?: string) => Boolean(href && /^https?:\/\//.test(href))

// 본문 Markdown. 위험한 태그와 속성은 rehype-sanitize가 지운다
export function Markdown({ children, confirmLinks, anchorHeadings }: Props) {
  const [pending, setPending] = useState<string>()
  let heading = 0
  const anchor = (Tag: 'h1' | 'h2' | 'h3') => ({ children: text }: { children?: React.ReactNode }) => (
    <Tag id={`section-${heading++}`} tabIndex={-1}>{text}</Tag>
  )

  const components: Components = {
    a: ({ href, children: text }) => {
      if (!external(href)) return <a href={href}>{text}</a>
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer nofollow ugc"
          onClick={(event) => {
            if (!confirmLinks) return
            event.preventDefault()
            setPending(href)
          }}
        >
          {confirmLinks ? href : text}
        </a>
      )
    },
    ...(anchorHeadings ? { h1: anchor('h1'), h2: anchor('h2'), h3: anchor('h3') } : {}),
    img: ({ src, alt }) => <img src={typeof src === 'string' ? src : undefined} alt={alt ?? ''} loading="lazy" />,
  }

  return (
    <div className={styles.markdown}>
      <ReactMarkdown rehypePlugins={[rehypeSanitize]} components={components}>{children}</ReactMarkdown>
      <ConfirmModal
        open={pending !== undefined}
        kind="link"
        title="다른 사이트로 이동할까요?"
        body="써머키 밖의 주소예요. 주소를 확인한 뒤 이동해 주세요"
        address={pending}
        confirmLabel="이동하기"
        onConfirm={() => {
          window.open(pending, '_blank', 'noopener,noreferrer')
          setPending(undefined)
        }}
        onCancel={() => setPending(undefined)}
      />
    </div>
  )
}
