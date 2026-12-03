import { useState } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import remarkGfm from 'remark-gfm'
import { ConfirmModal } from '../ui'
import styles from './Markdown.module.css'

type Props = {
  children: string
  // 새 회원의 글은 링크 주소를 그대로 보이고 이동 전에 묻는다
  confirmLinks?: boolean
  // 목차에서 옮겨 갈 수 있게 제목에 section-순번 id를 붙인다
  anchorHeadings?: boolean
}

type Node = { type: string; tagName?: string; properties?: Record<string, unknown>; children?: Node[] }

// 정리를 마친 뒤 1에서 3단계 제목에 순서대로 section-번호 id를 붙인다
const numberHeadings = () => (tree: Node) => {
  let n = 0
  const walk = (node: Node) => {
    if (node.type === 'element' && /^h[1-3]$/.test(node.tagName ?? '')) node.properties = { ...node.properties, id: `section-${n++}`, tabIndex: -1 }
    node.children?.forEach(walk)
  }
  walk(tree)
}

// remark가 각주 id에 이미 user-content- 접두어를 붙이므로 sanitize가 한 번 더 붙이지 않게 한다. 원시 HTML은 받지 않는다
const schema = { ...defaultSchema, clobberPrefix: '' }
const sanitize: [typeof rehypeSanitize, typeof schema] = [rehypeSanitize, schema]

const external = (href?: string) => Boolean(href && /^https?:\/\//.test(href))

// 본문 Markdown. 맨 주소도 링크로 바꾸고 위험한 태그와 속성은 rehype-sanitize가 지운다
export function Markdown({ children, confirmLinks, anchorHeadings }: Props) {
  const [pending, setPending] = useState<string>()

  const components: Components = {
    // node는 DOM 속성이 아니라 뺀다. 각주 왕복 이동에 쓰는 id 같은 속성은 그대로 넘긴다
    a: ({ node: _node, href, children: text, ...rest }) => {
      if (!external(href)) return <a {...rest} href={href}>{text}</a>
      return (
        <a
          {...rest}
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
    img: ({ src, alt }) => <img src={typeof src === 'string' ? src : undefined} alt={alt ?? ''} loading="lazy" />,
  }

  return (
    <div className={styles.markdown}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={anchorHeadings ? [sanitize, numberHeadings] : [sanitize]} components={components}>{children}</ReactMarkdown>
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
