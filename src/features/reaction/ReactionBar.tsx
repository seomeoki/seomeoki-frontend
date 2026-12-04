import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Bookmark, Flag, Heart, Link2, MoreHorizontal, Pencil, Share2, ThumbsUp, Trash2 } from 'lucide-react'
import { useLoginPrompt, useMe } from '../auth'
import { postKey, setReaction, type PostDetail } from '../post/detail'
import { useToast } from '../../shared/ui'
import { copyLink, postUrl } from './share'
import { ShareSheet } from './ShareSheet'
import styles from './ReactionBar.module.css'

type Props = {
  post: PostDetail
  role: 'reader' | 'author' | 'owner'
  onEdit: () => void
  onDelete: () => void
  onReport: () => void
}

type Kind = 'like' | 'save'

// 좋아요, 저장, 써봤어요 수, 공유, 더 보기. 좋아요와 저장은 먼저 바꾸고 실패하면 되돌린다
export function ReactionBar({ post, role, onEdit, onDelete, onReport }: Props) {
  const { data: me } = useMe()
  const requestLogin = useLoginPrompt()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [sharing, setSharing] = useState(false)
  const liked = post.viewer?.liked ?? false
  const saved = post.viewer?.saved ?? false
  const url = postUrl(post.id, post.space === 'COMMUNITY')
  const removed = post.removedByOwner === true

  async function toggle(kind: Kind) {
    if (!me) {
      requestLogin(kind === 'like' ? '좋아요를 누르려면 로그인해 주세요' : '글을 저장하려면 로그인해 주세요')
      return
    }
    const key = postKey(post.id)
    const before = queryClient.getQueryData<PostDetail>(key)
    if (!before) return
    const on = !(kind === 'like' ? liked : saved)
    const countKey = kind === 'like' ? 'likeCount' : 'saveCount'
    const viewer = before.viewer ?? { liked: false, saved: false }
    queryClient.setQueryData<PostDetail>(key, {
      ...before,
      [countKey]: Math.max(0, before[countKey] + (on ? 1 : -1)),
      viewer: { ...viewer, [kind === 'like' ? 'liked' : 'saved']: on },
    })
    try {
      await setReaction(post.id, kind, on)
      if (kind === 'save') queryClient.invalidateQueries({ queryKey: ['saves'] })
    } catch {
      queryClient.setQueryData(key, before)
      const what = kind === 'like' ? '좋아요를' : '저장을'
      toast({ kind: 'error', message: `${what} 반영하지 못했어요. 잠시 뒤 다시 시도해 주세요`, action: { label: '다시 시도', onClick: () => toggle(kind) } })
    }
  }

  return (
    <div className={styles.bar}>
      {!removed && (
        <>
          <button type="button" className={styles.action} aria-pressed={liked} onClick={() => toggle('like')}>
            <Heart aria-hidden className={liked ? styles.liked : undefined} />
            좋아요 {post.likeCount}
          </button>
          <button type="button" className={styles.action} aria-pressed={saved} aria-label="저장" onClick={() => toggle('save')}>
            <Bookmark aria-hidden className={saved ? styles.saved : undefined} />
          </button>
        </>
      )}
      {post.recipe && (
        <a className={styles.action} href="#tried">
          <ThumbsUp aria-hidden />
          써봤어요 {post.recipe.tried.successCount + post.recipe.tried.failCount}
        </a>
      )}
      <span className={styles.spacer} />
      <button type="button" className={styles.icon} aria-label="공유하기" onClick={() => setSharing(true)}>
        <Share2 aria-hidden />
      </button>
      <MoreMenu
        items={[
          { label: '링크 복사', icon: <Link2 aria-hidden />, onSelect: () => copyLink(url, toast) },
          ...(removed ? [] : role !== 'reader'
            ? [
                ...(role === 'author' ? [{ label: '수정하기', icon: <Pencil aria-hidden />, onSelect: onEdit }] : []),
                { label: '삭제하기', icon: <Trash2 aria-hidden />, onSelect: onDelete, danger: true },
              ]
            : [{ label: '신고하기', icon: <Flag aria-hidden />, onSelect: onReport, danger: true }]),
        ]}
      />
      <ShareSheet open={sharing} title={post.title || post.body?.slice(0, 60) || '써머키 글'} url={url} onClose={() => setSharing(false)} />
    </div>
  )
}

type MenuItem = { label: string; icon: React.ReactNode; onSelect: () => void; danger?: boolean; disabled?: boolean }

// 더 보기 메뉴. Esc와 바깥 누름으로 닫고 단추로 포커스를 돌린다
export function MoreMenu({ items, label = '더 보기' }: { items: MenuItem[]; label?: string }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    wrap.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus()
    const outside = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const list = [...(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])]
    const index = list.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'Escape') {
      event.stopPropagation()
      close()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      list[(index + 1) % list.length]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      list[(index - 1 + list.length) % list.length]?.focus()
    } else if (event.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div ref={wrap} className={styles.menuWrap} onKeyDown={onKeyDown}>
      <button ref={trigger} type="button" className={styles.icon} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <MoreHorizontal aria-hidden />
      </button>
      {open && (
        <ul className={styles.menu} role="menu">
          {items.map((item) => (
            <li key={item.label} role="none">
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                className={item.danger ? `${styles.item} ${styles.danger}` : styles.item}
                onClick={() => {
                  close()
                  item.onSelect()
                }}
              >
                {item.icon}
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
