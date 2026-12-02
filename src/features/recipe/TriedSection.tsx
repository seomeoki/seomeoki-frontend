import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Pencil, ThumbsUp, Trash2 } from 'lucide-react'
import { useLocation } from 'react-router'
import { Button, ConfirmModal, InfiniteList, useToast } from '../../shared/ui'
import { useLoginPrompt, useMe } from '../auth'
import { postKey } from '../post/detail'
import { MoreMenu } from '../reaction/ReactionBar'
import { useTools } from '../topic/api'
import { TriedRecordRow } from '../user/TriedRecordRow'
import { createTried, deleteTried, triedKey, updateTried, useTriedList, type Tried } from './tried'
import { TriedModal } from './TriedModal'
import styles from './TriedSection.module.css'

type Props = {
  postId: number
  recipeTitle: string
  isAuthor: boolean
  count: number
}

// 레시피 상세의 써봤어요 기록과 남기기. 알림과 프로필이 #tried로 이 자리에 온다
export function TriedSection({ postId, recipeTitle, isAuthor, count }: Props) {
  const list = useTriedList(postId)
  const { data: tools } = useTools()
  const { data: me } = useMe()
  const requestLogin = useLoginPrompt()
  const queryClient = useQueryClient()
  const toast = useToast()
  const { hash } = useLocation()
  const [writing, setWriting] = useState<Tried | 'new' | null>(null)
  const [removing, setRemoving] = useState<Tried | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (hash === '#tried' && list.data) document.getElementById('tried')?.scrollIntoView({ block: 'start' })
  }, [hash, list.data])

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: triedKey(postId) }),
      queryClient.invalidateQueries({ queryKey: postKey(postId) }),
      queryClient.invalidateQueries({ queryKey: ['profile'] }),
    ])
  }

  function open() {
    if (!me) requestLogin('써봤어요를 남기려면 로그인해 주세요')
    else setWriting('new')
  }

  async function remove() {
    if (!removing) return
    setPending(true)
    try {
      await deleteTried(removing.id)
      await refresh()
      toast({ kind: 'success', message: '써봤어요 기록을 지웠어요' })
    } catch {
      toast({ kind: 'error', message: '기록을 지우지 못했어요. 잠시 뒤 다시 시도해 주세요' })
    } finally {
      setPending(false)
      setRemoving(null)
    }
  }

  return (
    <section id="tried" className={styles.section} aria-labelledby="tried-title" tabIndex={-1}>
      <h2 id="tried-title" className="text-headline">써봤어요 {count}</h2>
      {!isAuthor && (
        <Button variant="secondary" className={styles.write} icon={<ThumbsUp aria-hidden />} onClick={open}>써봤어요 남기기</Button>
      )}
      <InfiniteList
        query={list}
        noun="써봤어요 기록"
        className={styles.list}
        empty={<p className={styles.empty}>{isAuthor ? '아직 써본 사람이 없어요' : '아직 써본 사람이 없어요. 처음으로 해 보고 결과를 알려 주세요'}</p>}
        renderItem={(record) => (
          <TriedRecordRow
            key={record.id}
            record={record}
            tools={tools}
            actions={
              me && record.author.id === me.id ? (
                <MoreMenu
                  label="내 써봤어요 기록 더 보기"
                  items={[
                    { label: '수정하기', icon: <Pencil aria-hidden />, onSelect: () => setWriting(record) },
                    { label: '삭제하기', icon: <Trash2 aria-hidden />, onSelect: () => setRemoving(record), danger: true },
                  ]}
                />
              ) : undefined
            }
          />
        )}
      />
      {writing && (
        <TriedModal
          key={writing === 'new' ? 'new' : writing.id}
          open
          recipeTitle={recipeTitle}
          initial={writing === 'new' ? undefined : writing}
          onClose={() => setWriting(null)}
          onSubmit={async (input, confirm) => {
            if (writing === 'new') await createTried(postId, input, confirm)
            else await updateTried(writing.id, input, confirm)
            setWriting(null)
            await refresh()
            toast({ kind: 'success', message: writing === 'new' ? '써봤어요를 남겼어요. 고마워요' : '써봤어요 기록을 고쳤어요' })
          }}
        />
      )}
      <ConfirmModal
        open={removing !== null}
        kind="destructive"
        title="써봤어요 기록을 지울까요?"
        body="지우면 되돌릴 수 없어요. 레시피의 써봤어요 수에서도 빠져요"
        confirmLabel="지우기"
        loading={pending}
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </section>
  )
}
