import { UserRound } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useLoginPrompt, useMe } from '../../features/auth'
import { POST_TYPES, PostList, postTypeLabel, useListFilter, usePostList, type Feed, type PostType } from '../../features/post'
import { Button, Chip } from '../../shared/ui'
import { PersonList, PersonRow, useRecommendedPeople } from '../../features/user'
import { HomeSidebar } from './HomeSidebar'
import { HomeIntro, HomeSearch } from './HomeIntro'
import styles from './HomePage.module.css'

const desktop = '(min-width: 1200px)'
const isDesktop = () => window.matchMedia?.(desktop).matches ?? false

function subscribeWidth(listener: () => void) {
  const query = window.matchMedia?.(desktop)
  query?.addEventListener('change', listener)
  return () => query?.removeEventListener('change', listener)
}

export default function HomePage() {
  const wide = useSyncExternalStore(subscribeWidth, isDesktop)
  const { data: me, isPending: mePending } = useMe()
  const requestLogin = useLoginPrompt()
  const { feed: requestedFeed, sort, type, update } = useListFilter()
  // 방문자는 팔로잉 피드를 볼 수 없다
  const feed = me ? requestedFeed : 'all'
  const list = usePostList({ feed, sort, type }, !mePending)

  const chooseFeed = (next: Feed) => {
    if (next === 'following' && !me) {
      requestLogin('팔로잉 글을 보려면 로그인해 주세요')
      return
    }
    update('feed', next === 'following' ? next : undefined)
  }

  return (
    <section className={styles.page} data-wide>
      <HomeSearch />
      <div className={styles.feedColumn}>
        <HomeIntro />
        <div className={styles.toolbar}>
          <div className={styles.feeds} role="group" aria-label="보여 줄 글">
            {(['all', 'following'] as const).map((value) => (
              <button key={value} type="button" className={styles.feed} aria-pressed={feed === value} onClick={() => chooseFeed(value)}>
                {value === 'all' ? '전체' : '팔로잉'}
              </button>
            ))}
          </div>
          <div className={styles.sorts} role="group" aria-label="정렬">
            {(['latest', 'popular'] as const).map((value) => (
              <button key={value} type="button" className={styles.sort} aria-pressed={sort === value} onClick={() => update('sort', value === 'popular' ? value : undefined)}>
                {value === 'latest' ? '최신' : '인기'}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.types} role="group" aria-label="글 유형">
          <Chip selected={!type} onClick={() => update('type')}>전체</Chip>
          {POST_TYPES.map((value) => (
            <Chip key={value} selected={type === value} onClick={() => update('type', value)}>{postTypeLabel[value]}</Chip>
          ))}
        </div>

        <PostList
          query={list}
          empty={
            feed === 'following' && !type ? (
              <NoFollowing showPeople={!wide} />
            ) : (
              <Empty
                title={feed === 'following' ? `팔로우한 사람이 올린 ${typeWord(type)} 아직 없어요` : `아직 올라온 ${typeWord(type)} 없어요`}
                description={feed === 'following' ? `전체 탭에서 다른 사람들이 쓴 ${type ? postTypeLabel[type] + ' 글' : '글'}을 둘러보세요` : '첫 글을 남겨 주세요'}
                action={feed === 'following' && <Button variant="secondary" onClick={() => update('feed')}>전체에서 {type ? postTypeLabel[type] : '글'} 보기</Button>}
              />
            )
          }
        />
      </div>
      {wide && <HomeSidebar showAllPeople={feed === 'following' && !type && list.data?.pages[0]?.items.length === 0} />}
    </section>
  )
}

// 유형 이름 뒤에 붙는 조사
const subject: Record<PostType, string> = { STORY: '자유 글이', TIP: '팁이', RECIPE: '레시피가', QUESTION: '질문이', RESULT: '결과물이' }
const typeWord = (type?: PostType) => (type ? subject[type] : '글이')

function Empty({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className={styles.empty}>
      <p className="text-headline">{title}</p>
      <p className={styles.description}>{description}</p>
      {action}
    </div>
  )
}

// 팔로우한 사람이 없으면 활동 중인 사람을 추천한다
function NoFollowing({ showPeople }: { showPeople: boolean }) {
  const people = useRecommendedPeople()
  return (
    <>
      <div className={styles.empty}>
        <UserRound aria-hidden />
        <p className="text-headline">아직 팔로우한 사람이 없어요</p>
        <p className={styles.description}>팔로우하면 그 사람이 올린 글과 써봤어요 기록이 여기에 모여요</p>
      </div>
      {showPeople && people.data && people.data.length > 0 && (
        <section aria-labelledby="recommended-people">
          <h2 id="recommended-people" className="text-title-3">고른 주제에서 활발한 사람</h2>
          <PersonList>
            {people.data.map((person) => <PersonRow key={person.user.id ?? person.user.nickname} person={person} />)}
          </PersonList>
        </section>
      )}
    </>
  )
}
