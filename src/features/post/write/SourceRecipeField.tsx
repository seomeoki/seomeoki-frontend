import { useEffect, useRef, useState } from 'react'
import { Link2, X } from 'lucide-react'
import { Button, Input, Modal, Radio, buttonClass } from '../../../shared/ui'
import { useSearch } from '../../search'
import { usePostList } from '../api'
import type { RecipeReference } from '../detail'
import { FieldError } from './fields'
import styles from './PostForm.module.css'

type Props = {
  value: RecipeReference | null
  postId?: number
  error?: string
  onChange: (source: RecipeReference | null) => void
}

export function SourceRecipeField({ value, postId, error, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  return (
    <div className={styles.field}>
      <span className={styles.label}>고쳐 쓴 원본 (선택)</span>
      {value && <p>{value.deleted ? '원본 레시피가 삭제됐어요' : value.title}</p>}
      <div className={styles.sourceActions}>
        <button ref={opener} id="sourceRecipe" type="button" className={buttonClass('secondary')} aria-describedby={error ? 'sourceRecipe-error' : undefined} onClick={() => setOpen(true)}>
          <Link2 aria-hidden />{value ? '원본 바꾸기' : '원본 고르기'}
        </button>
        {value && <Button variant="ghost" onClick={() => { onChange(null); opener.current?.focus() }}>원본 연결 해제</Button>}
      </div>
      <FieldError id="sourceRecipe" message={error} />
      {open && <SourceRecipePicker value={value} postId={postId} onClose={() => setOpen(false)} onSelect={(source) => { onChange(source); setOpen(false) }} />}
    </div>
  )
}

function SourceRecipePicker({ value, postId, onClose, onSelect }: Pick<Props, 'value' | 'postId'> & { onClose: () => void; onSelect: (source: RecipeReference) => void }) {
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<RecipeReference | null>(value?.deleted ? null : value)
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 300)
    return () => clearTimeout(timer)
  }, [input])

  const recent = usePostList({ feed: 'all', sort: 'latest', type: 'RECIPE' }, input.trim() === '')
  const search = useSearch({ q: query, type: 'RECIPE', wiki: false })
  const results = query ? search : recent
  const posts = query ? search.data?.pages.flatMap((page) => page.posts?.items ?? []) : recent.data?.pages.flatMap((page) => page.items)
  const choices = posts?.filter((post) => post.type === 'RECIPE' && post.id !== postId)
  const loading = query !== input.trim() || results.isPending
  return (
    <Modal open title="고쳐 쓴 원본 고르기" onClose={onClose} className={styles.sourceDialog}
      actions={<Button disabled={!selected} onClick={() => selected && onSelect(selected)}>원본으로 연결</Button>}>
      <button type="button" aria-label="닫기" className={`${styles.iconButton} ${styles.sourceClose}`} onClick={onClose}><X aria-hidden /></button>
      <Input label="레시피 검색" type="search" placeholder="레시피 제목으로 검색" data-autofocus maxLength={100} value={input}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
            event.preventDefault()
            onClose()
          }
        }}
        onChange={(event) => { setInput(event.target.value); setSelected(null) }} />
      {loading ? <p role="status">레시피를 불러오는 중이에요</p> : (
        <>
          {choices?.length ? (
            <fieldset className={styles.sourceList} aria-label="원본 레시피">
              {choices.map((post) => (
                <Radio key={post.id} name="source-recipe" checked={selected?.id === post.id}
                  onChange={() => setSelected({ id: post.id, title: post.title, deleted: false })}
                  label={<><strong>{post.title}</strong><span>{post.author.nickname ?? (post.author.withdrawn ? '탈퇴한 회원' : '이름 없는 회원')}</span></>} />
              ))}
            </fieldset>
          ) : !results.isError && <p role="status">고를 수 있는 레시피가 없어요</p>}
          {results.isError && <p role="alert">레시피를 불러오지 못했어요</p>}
          {results.isError ? (
            <Button variant="secondary" onClick={() => results.isFetchNextPageError ? results.fetchNextPage() : results.refetch()}>다시 시도</Button>
          ) : results.hasNextPage && <Button variant="secondary" loading={results.isFetchingNextPage} onClick={() => results.fetchNextPage()}>더 보기</Button>}
        </>
      )}
    </Modal>
  )
}
