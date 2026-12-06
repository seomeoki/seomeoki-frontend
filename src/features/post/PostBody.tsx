import { Markdown } from '../../shared/markdown/Markdown'

export function PostBody({ body, attempts, confirmLinks, mentionedNicknames }: { body: string; attempts?: string; confirmLinks?: boolean; mentionedNicknames?: string[] }) {
  return (
    <>
      {body && <Markdown confirmLinks={confirmLinks} mentionedNicknames={mentionedNicknames}>{body}</Markdown>}
      {attempts?.trim() && <Markdown confirmLinks={confirmLinks}>{'## 해 본 것\n\n' + attempts.trim()}</Markdown>}
    </>
  )
}
