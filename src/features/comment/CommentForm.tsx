import { useEffect, useId, useRef, useState } from 'react'
import { TriangleAlert, X } from 'lucide-react'
import { ApiError, type FieldError } from '../../shared/api'
import { Avatar, Button, SecretConfirm } from '../../shared/ui'
import type { Author } from '../post/types'
import { searchNicknames } from './api'
import { insertMention, mentionQuery } from './mention'
import styles from './Comment.module.css'

const MAX = 5000

type Props = {
  me: { nickname: string | null; profileImageUrl: string | null }
  initial?: string
  submitLabel: string
  placeholder: string
  // 답글이면 누구에게 다는지 보여 주고 닫을 수 있다
  replyTo?: string
  onCancel?: () => void
  // 이 글에서 댓글을 남긴 사람. 멘션 후보에 먼저 보인다
  participants: Author[]
  autoFocus?: boolean
  onSubmit: (body: string, confirm?: boolean) => Promise<void>
}

type Candidate = { nickname: string; profileImageUrl: string | null; hint: string }

// 댓글, 답글, 수정이 함께 쓰는 입력창. 실패해도 입력을 지우지 않는다
export function CommentForm({ me, initial = '', submitLabel, placeholder, replyTo, onCancel, participants, autoFocus, onSubmit }: Props) {
  const [body, setBody] = useState(initial)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string>()
  const [secret, setSecret] = useState<FieldError[] | null>(null)
  const [query, setQuery] = useState<string | null>(null)
  const [remote, setRemote] = useState<Author[]>([])
  const [active, setActive] = useState(0)
  const ref = useRef<HTMLTextAreaElement>(null)
  const listId = useId()

  useEffect(() => {
    const area = ref.current
    if (!autoFocus || !area) return
    // 고칠 때는 글 끝에서 이어 쓴다
    area.focus()
    area.setSelectionRange(area.value.length, area.value.length)
  }, [autoFocus])

  // 두 글자부터 서버에 후보를 묻는다
  useEffect(() => {
    if (!query || query.length < 1) return
    const controller = new AbortController()
    const timer = setTimeout(() => searchNicknames(query, controller.signal).then(setRemote), 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  const candidates: Candidate[] = []
  if (query !== null) {
    const seen = new Set<string>([me.nickname ?? ''])
    const add = (author: Author, hint: string) => {
      if (!author.nickname || seen.has(author.nickname) || !author.nickname.startsWith(query)) return
      seen.add(author.nickname)
      candidates.push({ nickname: author.nickname, profileImageUrl: author.profileImageUrl, hint })
    }
    participants.forEach((a) => add(a, '이 글에 참여한 사람'))
    if (query) remote.forEach((a) => add(a, '회원'))
    candidates.splice(8)
  }
  const open = candidates.length > 0

  function change(value: string, caret: number) {
    setBody(value)
    setError(undefined)
    setQuery(mentionQuery(value, caret))
    setActive(0)
  }

  function pick(nickname: string) {
    const area = ref.current
    if (!area) return
    const next = insertMention(body, area.selectionStart, nickname)
    setBody(next.text)
    setQuery(null)
    requestAnimationFrame(() => {
      area.focus()
      area.setSelectionRange(next.caret, next.caret)
    })
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    // 한글 조합 중의 Enter는 조합 확정이다
    if (!open || event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((active + step + candidates.length) % candidates.length)
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault()
      pick(candidates[active].nickname)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setQuery(null)
    }
  }

  async function submit(confirm?: boolean) {
    const text = body.trim()
    if (!text) {
      setError('내용을 적어 주세요')
      ref.current?.focus()
      return
    }
    setSending(true)
    setError(undefined)
    setSecret(null)
    try {
      await onSubmit(text, confirm)
      setBody('')
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SECRET_DETECTED') setSecret(e.fieldErrors)
      else if (e instanceof ApiError && e.status === 403) setError('지금은 댓글을 쓸 수 없는 상태예요')
      else if (e instanceof ApiError && e.status === 401) setError('로그인이 풀렸어요. 다시 로그인해 주세요')
      else setError(e instanceof ApiError && e.status === 0 ? e.message : '등록하지 못했어요. 쓴 내용은 그대로 있어요')
    } finally {
      setSending(false)
    }
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      {replyTo && (
        <p className={styles.replyTo}>
          {replyTo}님에게 답글
          <button type="button" className={styles.iconButton} aria-label="답글 쓰기 닫기" onClick={onCancel}><X aria-hidden /></button>
        </p>
      )}
      {open && (
        <ul id={listId} className={styles.mentions} role="listbox" aria-label="멘션할 사람">
          {candidates.map((c, i) => (
            <li
              key={c.nickname}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? `${styles.mention} ${styles.activeMention}` : styles.mention}
              onPointerDown={(event) => {
                event.preventDefault()
                pick(c.nickname)
              }}
            >
              <Avatar nickname={c.nickname} src={c.profileImageUrl} size={24} />
              <span>
                <span className="text-label-2">{c.nickname}</span>
                <span className={styles.hint}>{c.hint}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.inputRow}>
        <Avatar nickname={me.nickname ?? '나'} src={me.profileImageUrl} size={32} />
        <textarea
          ref={ref}
          className={styles.textarea}
          aria-label={placeholder}
          placeholder={placeholder}
          value={body}
          maxLength={MAX}
          rows={body.includes('\n') || body.length > 40 ? 3 : 1}
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={open ? `${listId}-${active}` : undefined}
          aria-invalid={error ? true : undefined}
          onChange={(e) => change(e.target.value, e.target.selectionStart)}
          onKeyDown={onKeyDown}
          onBlur={() => setQuery(null)}
        />
        {!onCancel || replyTo ? (
          <Button type="submit" variant="secondary" loading={sending} disabled={!body.trim()}>{submitLabel}</Button>
        ) : null}
      </div>
      {onCancel && !replyTo && (
        <div className={styles.editActions}>
          <Button variant="ghost" onClick={onCancel}>취소</Button>
          <Button type="submit" variant="secondary" loading={sending}>{submitLabel}</Button>
        </div>
      )}
      {error && (
        <p className={styles.formError} role="alert">
          <TriangleAlert aria-hidden />
          {error}
          {error.startsWith('등록하지') && <Button variant="ghost" onClick={() => submit()}>다시 시도</Button>}
        </p>
      )}
      <SecretConfirm findings={secret} onConfirm={() => submit(true)} onCancel={() => setSecret(null)} />
    </form>
  )
}
