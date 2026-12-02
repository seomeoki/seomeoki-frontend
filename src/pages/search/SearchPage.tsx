import { useEffect, useState, type FormEvent } from 'react'
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query'
import { ArrowLeft, ChevronDown, ChevronRight, History, Search, X } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { POST_TYPES, PostList, postTypeLabel, type PostSummary, type PostType } from '../../features/post'
import { useRecentSearches, useSearch, type WikiSearchItem } from '../../features/search'
import { useTools, useTopics, type TaxonomyItem } from '../../features/topic/api'
import type { CursorPage } from '../../shared/api'
import { timeAgo } from '../../shared/lib/time'
import { Button, Chip, IconButton, InfiniteList, Modal, buttonClass } from '../../shared/ui'
import styles from './SearchPage.module.css'

const MAX_QUERY = 100
const WIKI_TAB = 'wiki'

type Page<T> = UseInfiniteQueryResult<InfiniteData<CursorPage<T>>>

// 검색어, 결과 구분, 필터는 모두 주소에 담는다
function useSearchState() {
  const [params, setParams] = useSearchParams()
  const q = (params.get('q') ?? '').trim().slice(0, MAX_QUERY)
  const tab = params.get('tab')
  const wiki = tab === WIKI_TAB
  const type = POST_TYPES.includes(tab as PostType) ? (tab as PostType) : undefined
  const topic = params.get('topic') ?? undefined
  const tool = params.get('tool') ?? undefined
  const update = (changes: Record<string, string | undefined>, push = false) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: !push })
  }
  return { q, tab: wiki ? WIKI_TAB : type, wiki, type, topic, tool, update }
}

export default function SearchPage() {
  const state = useSearchState()
  const { q, update } = state
  const recent = useRecentSearches()
  const navigate = useNavigate()

  const { add } = recent
  // 위쪽 바에서 검색해 들어온 경우도 최근 검색에 남긴다
  useEffect(() => {
    if (q) add(q)
  }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (value: string) => {
    const query = value.trim().slice(0, MAX_QUERY)
    if (query) update({ q: query }, true)
  }

  return (
    <section className={styles.page}>
      <title>{q ? `${q} 검색 | 써머키` : '검색 | 써머키'}</title>
      <h1 className="visually-hidden">검색</h1>
      <div className={styles.header}>
        <IconButton label="뒤로" icon={<ArrowLeft />} onClick={() => navigate(-1)} className={styles.back} />
        <SearchField key={q} initial={q} onSubmit={submit} />
      </div>
      {q ? <Results {...state} /> : <Recent recent={recent} onPick={submit} />}
    </section>
  )
}

function SearchField({ initial, onSubmit }: { initial: string; onSubmit: (value: string) => void }) {
  const [value, setValue] = useState(initial)
  const handle = (event: FormEvent) => {
    event.preventDefault()
    onSubmit(value)
  }
  return (
    <form role="search" className={styles.field} onSubmit={handle}>
      <Search aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        maxLength={MAX_QUERY}
        enterKeyHint="search"
        placeholder="하고 싶은 일이나 도구로 찾아보기"
        aria-label="검색어"
        autoFocus={!initial}
      />
      {value && (
        <button type="button" className={styles.clear} aria-label="검색어 지우기" onClick={(event) => {
          setValue('')
          event.currentTarget.form?.querySelector('input')?.focus()
        }}>
          <X aria-hidden />
        </button>
      )}
    </form>
  )
}

function Recent({ recent, onPick }: { recent: ReturnType<typeof useRecentSearches>; onPick: (value: string) => void }) {
  return (
    <div className={styles.recent}>
      {recent.items.length > 0 && (
        <section aria-labelledby="recent-searches">
          <div className={styles.recentHead}>
            <h2 id="recent-searches" className={styles.caption}>최근 검색</h2>
            <button type="button" className={styles.textButton} onClick={recent.clear}>모두 지우기</button>
          </div>
          <ul className={styles.plain}>
            {recent.items.map((item) => (
              <li key={item} className={styles.recentRow}>
                <button type="button" className={styles.recentPick} onClick={() => onPick(item)}>
                  <History aria-hidden />
                  {item}
                </button>
                <IconButton label={`${item} 지우기`} icon={<X />} onClick={() => recent.remove(item)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className={styles.tip}>도구 이름 대신 하고 싶은 일로 찾아보면 더 많이 나와요. 예를 들어 회의록 정리처럼요</p>
    </div>
  )
}

type ResultsProps = ReturnType<typeof useSearchState>

function Results({ q, tab, wiki, type, topic, tool, update }: ResultsProps) {
  const search = useSearch({ q, type, wiki, topic, tool })
  const { data: topics } = useTopics()
  const { data: tools } = useTools()
  const first = search.data?.pages[0]
  const wikiPreview = !wiki && !type ? (first?.wiki?.items ?? []).slice(0, 3) : []
  const nothing = first && !first.posts?.items.length && !first.wiki?.items.length

  const pick = (next?: string) => update({ tab: next })
  const empty = nothing ? <NoResults q={q} filtered={Boolean(topic || tool)} onReset={() => update({ topic: undefined, tool: undefined })} /> : null

  return (
    <>
      <div className={styles.tabs} role="group" aria-label="결과 구분">
        <button type="button" className={styles.tab} aria-pressed={!tab} onClick={() => pick()}>전체</button>
        {POST_TYPES.map((value) => (
          <button key={value} type="button" className={styles.tab} aria-pressed={tab === value} onClick={() => pick(value)}>{postTypeLabel[value]}</button>
        ))}
        <button type="button" className={styles.tab} aria-pressed={wiki} onClick={() => pick(WIKI_TAB)}>위키</button>
      </div>

      {!wiki && (
        <div className={styles.filters}>
          <FilterButton label="도구" title="도구로 거르기" options={tools ?? []} value={tool} onApply={(slug) => update({ tool: slug })} />
          <FilterButton label="주제" title="주제로 거르기" options={topics ?? []} value={topic} onApply={(slug) => update({ topic: slug })} />
        </div>
      )}
      {(topic || tool) && !wiki && <p className={styles.caption}>위키 문서에는 도구와 주제가 없어 필터를 고르면 글만 찾아요</p>}

      {wikiPreview.length > 0 && (
        <section aria-labelledby="wiki-results" className={styles.wikiPreview}>
          <div className={styles.recentHead}>
            <h2 id="wiki-results" className="text-headline">위키 문서</h2>
            <button type="button" className={styles.textButton} onClick={() => pick(WIKI_TAB)}>위키 결과 모두 보기</button>
          </div>
          <ul className={styles.plain}>{wikiPreview.map((item) => <WikiRow key={item.id} item={item} />)}</ul>
        </section>
      )}

      {wiki ? (
        <InfiniteList
          query={pickPages(search, 'wiki') as Page<WikiSearchItem>}
          noun="위키 문서"
          empty={empty ?? <p className={styles.none}>이 검색어로 찾은 위키 문서가 없어요</p>}
          renderItem={(item) => <WikiRow key={item.id} item={item} />}
        />
      ) : (
        <PostList query={pickPages(search, 'posts') as Page<PostSummary>} noun="검색 결과" empty={empty} />
      )}
    </>
  )
}

// 검색 응답의 한쪽 목록만 커서 목록처럼 넘긴다
function pickPages(query: ReturnType<typeof useSearch>, side: 'posts' | 'wiki') {
  if (!query.data) return query
  const pages = query.data.pages.map((page) => page[side] ?? { items: [], nextCursor: null })
  return { ...query, data: { ...query.data, pages } }
}

function WikiRow({ item }: { item: WikiSearchItem }) {
  return (
    <li>
      <Link to={`/wiki/${encodeURIComponent(item.slug)}`} className={styles.wikiRow}>
        <span className={styles.wikiText}>
          <span className={styles.wikiTitle}>{item.title}</span>
          {item.excerpt && <span className={styles.wikiExcerpt}>{item.excerpt}</span>}
          <span className={styles.caption}>{timeAgo(item.updatedAt)} 고침</span>
        </span>
        <ChevronRight aria-hidden />
      </Link>
    </li>
  )
}

function NoResults({ q, filtered, onReset }: { q: string; filtered: boolean; onReset: () => void }) {
  return (
    <div className={styles.empty}>
      <Search aria-hidden />
      <p className="text-headline">찾는 글이 아직 없어요</p>
      <p className={styles.description}>이 내용으로 질문을 올리면 해 본 사람이 답해 줄 수 있어요</p>
      {filtered && <Button variant="secondary" onClick={onReset}>필터 없이 다시 찾기</Button>}
      <div className={styles.ask}>
        <p className={styles.caption}>질문 제목으로 이렇게 들어가요</p>
        <p className="text-headline">{q}</p>
        <Link to={`/write?type=QUESTION&title=${encodeURIComponent(q)}`} className={buttonClass('primary')}>이 내용으로 질문하기</Link>
      </div>
    </div>
  )
}

type FilterProps = { label: string; title: string; options: TaxonomyItem[]; value?: string; onApply: (slug?: string) => void }

// 서버가 도구와 주제를 하나씩만 받으므로 한 가지만 고른다
function FilterButton({ label, title, options, value, onApply }: FilterProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  const current = options.find((option) => option.slug === value)
  const close = () => setOpen(false)
  return (
    <>
      <button
        type="button"
        className={styles.filter}
        aria-pressed={Boolean(current)}
        onClick={() => {
          setDraft(value)
          setOpen(true)
        }}
      >
        {current ? `${label} ${current.name}` : label}
        <ChevronDown aria-hidden />
      </button>
      <Modal
        open={open}
        onClose={close}
        title={title}
        className={styles.sheet}
        actions={
          <>
            <Button variant="secondary" onClick={() => setDraft(undefined)}>초기화</Button>
            <Button data-autofocus onClick={() => {
              onApply(draft)
              close()
            }}>적용</Button>
          </>
        }
      >
        <p className={styles.description}>한 가지를 고르면 그 {label}의 글만 보여요</p>
        <div className={styles.choices} role="group" aria-label={label}>
          {options.map((option) => (
            <Chip key={option.id} selected={draft === option.slug} onClick={() => setDraft(draft === option.slug ? undefined : option.slug)}>{option.name}</Chip>
          ))}
        </div>
      </Modal>
    </>
  )
}
