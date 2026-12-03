import { useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { Bell, Check, Heart, MessageCircle, Plus, TriangleAlert, AtSign, Flag } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { LoginRequired, unreadCountQueryKey, useMe } from '../../features/auth'
import { describe, groupLabel, markRead, notificationsKey, useNotifications, type Notification, type NotificationType } from '../../features/notification'
import { authorView } from '../../features/user/author'
import { AuthorNames } from '../../features/user/AuthorLine'
import { FollowButton, useProfile } from '../../features/user'
import { ApiError, api, type CursorPage } from '../../shared/api'
import { timeAgo } from '../../shared/lib/time'
import { Avatar, Button, InfiniteList, buttonClass, useToast } from '../../shared/ui'
import styles from './NotificationsPage.module.css'

type Pages = InfiniteData<CursorPage<Notification>>

const typeIcon: Record<NotificationType, typeof Bell> = {
  COMMENT: MessageCircle,
  LIKE: Heart,
  TRIED: Check,
  ACCEPTED: Check,
  MENTION: AtSign,
  NEW_FOLLOWER: Plus,
  RECHECK_REQUEST: TriangleAlert,
  REPORT_ACTION: Flag,
}

export default function NotificationsPage() {
  const { data: me, isPending } = useMe()
  const query = useNotifications(Boolean(me?.onboarded))
  const queryClient = useQueryClient()
  const toast = useToast()

  if (isPending) return null
  if (!me) {
    return (
      <section>
        <title>알림 | 써머키</title>
        <h1 className="text-title-2">알림</h1>
        <LoginRequired title="로그인하면 알림을 받을 수 있어요" description="내 글에 달린 댓글, 좋아요, 써봤어요와 새 팔로워 소식이 여기에 모여요" />
      </section>
    )
  }

  const items = query.data?.pages.flatMap((page) => page.items) ?? []
  const unread = items.filter((n) => !n.read).length
  // 묶음이 바뀌는 첫 알림 앞에 제목을 둔다
  const firstOfGroup = new Set(items.filter((n, i) => i === 0 || groupLabel(n.createdAt) !== groupLabel(items[i - 1].createdAt)).map((n) => n.id))

  // 읽음 표시는 바로 바꾸고 서버 요청은 뒤에서 보낸다
  function setRead(ids?: number[]) {
    queryClient.setQueryData<Pages>(notificationsKey, (data) =>
      data && { ...data, pages: data.pages.map((page) => ({ ...page, items: page.items.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)) })) })
    queryClient.setQueryData<{ count: number }>(unreadCountQueryKey, (data) => data && { count: ids ? Math.max(0, data.count - ids.length) : 0 })
  }

  async function readAll() {
    const before = queryClient.getQueryData<Pages>(notificationsKey)
    const count = unread
    setRead()
    try {
      await markRead()
      toast({ kind: 'success', message: `알림 ${count}개를 모두 읽음으로 표시했어요` })
    } catch {
      queryClient.setQueryData(notificationsKey, before)
      queryClient.invalidateQueries({ queryKey: unreadCountQueryKey })
      toast({ kind: 'error', message: '읽음으로 표시하지 못했어요. 잠시 뒤 다시 시도해 주세요' })
    }
  }

  function open(n: Notification) {
    if (n.read) return
    setRead([n.id])
    markRead([n.id]).catch(() => queryClient.invalidateQueries({ queryKey: ['notifications'] }))
  }

  return (
    <section className={styles.page}>
      <title>알림 | 써머키</title>
      <header className={styles.header}>
        <h1 className="text-title-2">알림</h1>
        {unread > 0 && <Button variant="ghost" onClick={readAll}>모두 읽음</Button>}
      </header>
      <InfiniteList
        query={query}
        noun="알림"
        renderItem={(n) => <NotificationRow key={n.id} notification={n} heading={firstOfGroup.has(n.id) ? groupLabel(n.createdAt) : undefined} onOpen={() => open(n)} />}
        empty={
          <div className={styles.empty}>
            <Bell aria-hidden />
            <p className="text-headline">아직 알림이 없어요</p>
            <p className={styles.description}>글을 쓰거나 댓글을 남기면 반응이 여기에 모여요</p>
            <Link to="/" className={buttonClass('secondary')}>홈에서 글 둘러보기</Link>
          </div>
        }
      />
    </section>
  )
}

type RowProps = { notification: Notification; heading?: string; onOpen: () => void }

function NotificationRow({ notification: n, heading, onOpen }: RowProps) {
  const { text, to, postId } = describe(n)
  const navigate = useNavigate()
  const toast = useToast()

  // 대상 글이 삭제됐으면 옮기지 않고 알린다
  async function go(event: React.MouseEvent<HTMLAnchorElement>) {
    onOpen()
    if (!postId || !to || event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    try {
      await api(`/posts/${postId}`)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        toast({ kind: 'error', message: '삭제되었거나 볼 수 없는 글이에요' })
        return
      }
    }
    navigate(to)
  }
  const Icon = typeIcon[n.type]
  const system = !n.actor
  const actor = authorView(n.actor)
  return (
    <>
      {heading && <li className={styles.group} aria-hidden>{heading}</li>}
      <li className={n.read ? styles.row : `${styles.row} ${styles.unread}`}>
        {!n.read && <span className={styles.dot} aria-hidden />}
        {system ? (
          <span className={styles.systemIcon} aria-hidden><TriangleAlert /></span>
        ) : (
          <Avatar nickname={actor.name} src={actor.image} size={40} />
        )}
        <div className={styles.text}>
          {n.actor?.agent && <div className={styles.actor}><AuthorNames author={n.actor} /></div>}
          {to ? (
            <Link to={to} className={styles.link} onClick={go}>
              {!n.read && <span className="visually-hidden">안 읽음, </span>}
              {text}
            </Link>
          ) : (
            <p className={styles.link}>{text}</p>
          )}
          {n.message && n.type !== 'REPORT_ACTION' && <p className={styles.preview}>{n.message}</p>}
          <p className={styles.meta}>
            <Icon aria-hidden />
            {timeAgo(n.createdAt)}
          </p>
        </div>
        {n.type === 'NEW_FOLLOWER' && !n.actor?.agent && n.actor?.nickname && <FollowBack nickname={n.actor.nickname} />}
      </li>
    </>
  )
}

// 새 팔로워에게 맞팔로우할 수 있게 한다. 이미 팔로우 중인지 알기 위해 프로필을 읽는다
function FollowBack({ nickname }: { nickname: string }) {
  const { data } = useProfile(nickname)
  if (!data) return null
  return <FollowButton nickname={nickname} following={data.following} />
}
