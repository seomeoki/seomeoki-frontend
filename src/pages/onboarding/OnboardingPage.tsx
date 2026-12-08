import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Pencil, TriangleAlert } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router'
import { LoginRequired, logout, meQueryKey, takeReturnTo, useSession } from '../../features/auth'
import { useTools, useTopics, type TaxonomyItem } from '../../features/topic/api'
import { PersonList, PersonRow, saveOnboarding, useRecommendedPeople } from '../../features/user'
import { ApiError } from '../../shared/api'
import { Button, Checkbox, Chip, IconButton, Input, buttonClass } from '../../shared/ui'
import styles from './OnboardingPage.module.css'

type Step = 'consent' | 'topics' | 'tools' | 'people' | 'welcome'

const NICKNAME = /^[가-힣A-Za-z0-9_]{2,20}$/
const NICKNAME_RULE = '2자에서 20자의 한글, 영문, 숫자, 밑줄만 쓸 수 있어요'
const NICKNAME_ERRORS = new Set(['NICKNAME_TAKEN', 'NICKNAME_RESERVED'])

export default function OnboardingPage() {
  const { data: me, isPending } = useSession()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>('consent')
  const [nickname, setNickname] = useState('')
  const [nicknameError, setNicknameError] = useState<string>()
  const [agreeAge, setAgreeAge] = useState(false)
  const [agreeTerms, setAgreeTerms] = useState(false)
  const [agreePrivacy, setAgreePrivacy] = useState(false)
  const [agreeLicense, setAgreeLicense] = useState(false)
  const [consentTried, setConsentTried] = useState(false)
  const [consentError, setConsentError] = useState<string>()
  const [topicIds, setTopicIds] = useState<number[]>([])
  const [toolIds, setToolIds] = useState<number[]>([])
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string>()
  const topics = useTopics()
  const tools = useTools()
  const headingRef = useRef<HTMLHeadingElement>(null)

  // 단계가 바뀌면 화면 낭독기와 키보드 사용자가 새 질문부터 읽게 한다
  useEffect(() => {
    if (step !== 'consent') headingRef.current?.focus()
  }, [step])

  if (isPending) return null
  if (!me) return <LoginRequired title="로그인한 뒤에 시작할 수 있어요" description="관심 주제와 쓰는 도구를 고르면 맞는 글이 먼저 보여요" />
  if (me.onboarded && step === 'consent') return <Navigate to="/" replace />

  const finish = () => navigate(takeReturnTo() ?? '/', { replace: true })

  function submitConsent() {
    setConsentTried(true)
    const error = NICKNAME.test(nickname) ? undefined : `닉네임은 ${NICKNAME_RULE}`
    setNicknameError(error)
    if (error) {
      document.getElementById('onboarding-nickname')?.focus()
      return
    }
    setConsentError(undefined)
    if (agreeAge && agreeTerms && agreePrivacy && agreeLicense) setStep('topics')
  }

  async function browseWithoutSignup() {
    await logout().catch(() => {})
    queryClient.setQueryData(meQueryKey, null)
    finish()
  }

  async function save(next: 'people' | 'home') {
    setSaving(true)
    setSaveError(undefined)
    try {
      await saveOnboarding({ nickname, topicIds, toolIds })
      await queryClient.invalidateQueries({ queryKey: meQueryKey })
      if (next === 'home') finish()
      else setStep('people')
    } catch (error) {
      if (error instanceof ApiError && (NICKNAME_ERRORS.has(error.code) || error.fieldErrors.some((f) => f.field === 'nickname'))) {
        setNicknameError(error.fieldErrors.find((f) => f.field === 'nickname')?.message ?? error.message)
        setStep('consent')
        // 동의 화면이 다시 그려진 뒤 오류가 난 닉네임 칸으로 포커스를 옮긴다
        requestAnimationFrame(() => document.getElementById('onboarding-nickname')?.focus())
      } else if (error instanceof ApiError && error.fieldErrors.some((f) => f.field === 'ageConfirmed' || f.field === 'termsVersion')) {
        // 서버가 나이 확인이나 약관 버전을 거절하면 동의 단계로 돌아가 다시 체크하게 한다
        const age = error.fieldErrors.some((f) => f.field === 'ageConfirmed')
        if (age) setAgreeAge(false)
        else setAgreeTerms(false)
        setConsentTried(true)
        setConsentError(age ? '만 14세 이상인지 다시 확인해 주세요' : '약관이 바뀌었어요. 이용 약관을 다시 확인해 주세요')
        setStep('consent')
      } else {
        setSaveError(error instanceof ApiError ? error.message : '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요')
      }
    } finally {
      setSaving(false)
    }
  }

  const toggle = (list: number[], id: number) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  if (step === 'consent') {
    const missing = consentTried && (!agreeAge || !agreeTerms || !agreePrivacy || !agreeLicense)
    return (
      <section className={styles.page}>
        <title>가입 | 써머키</title>
        <header className={styles.header}>
          <span className="text-headline">가입</span>
        </header>
        <h1 className="text-title-2">처음 오셨네요</h1>
        <p className={styles.description}>닉네임을 정하고 아래 항목을 확인하면 바로 시작할 수 있어요</p>
        <Input
          id="onboarding-nickname"
          label="닉네임"
          value={nickname}
          onChange={(e) => setNickname(e.target.value.trim())}
          helper={NICKNAME_RULE}
          error={nicknameError}
          autoComplete="nickname"
          maxLength={20}
        />
        <div className={styles.consents}>
          <ConsentRow checked={agreeAge} onChange={setAgreeAge} label="만 14세 이상입니다" description="만 14세 미만은 가입할 수 없어요" invalid={consentTried && !agreeAge} />
          <ConsentRow checked={agreeTerms} onChange={setAgreeTerms} label="이용 약관에 동의해요" description="글과 댓글을 올릴 때 지킬 규칙이 들어 있어요" to="/guide/terms" invalid={consentTried && !agreeTerms} />
          <ConsentRow checked={agreePrivacy} onChange={setAgreePrivacy} label="개인정보 처리방침을 확인했어요" description="로그인에 쓰는 정보와 기록의 보관, 삭제를 안내해요" to="/guide/privacy" invalid={consentTried && !agreePrivacy} />
          <ConsentRow checked={agreeLicense} onChange={setAgreeLicense} label="위키 기여와 재사용에 동의해요" description="위키 기여의 공개와 써머키 밖 재사용 조건을 안내해요" to="/guide/license" invalid={consentTried && !agreeLicense} />
          {missing && (
            <p className={styles.error} role="alert">
              <TriangleAlert aria-hidden />
              {consentError ?? (!agreeAge ? '만 14세 이상만 가입할 수 있어요' : !agreeTerms ? '이용 약관에 동의해야 가입할 수 있어요' : !agreePrivacy ? '개인정보 처리방침을 확인해야 가입할 수 있어요' : '위키 기여와 재사용에 동의해야 가입할 수 있어요')}
            </p>
          )}
        </div>
        <div className={styles.footer}>
          <Button onClick={submitConsent}>동의하고 시작하기</Button>
          <Button variant="ghost" onClick={browseWithoutSignup}>가입하지 않고 둘러보기</Button>
        </div>
      </section>
    )
  }

  if (step === 'welcome') {
    return (
      <section className={styles.page}>
        <title>반가워요 | 써머키</title>
        <h1 ref={headingRef} tabIndex={-1} className="text-title-2">반가워요, {me.nickname}님</h1>
        <p className={styles.description}>
          어떤 일에 AI를 쓰고 있는지 짧게 소개해 볼까요? 가입 인사는 자유 글로 올라가고, 비슷한 걸 하는 사람들이 먼저 말을 걸어 줄 거예요
        </p>
        <div className={styles.examples}>
          <p className="text-caption-1">이렇게 시작해도 좋아요</p>
          <p>디자인 과제 피드백 받을 때 AI를 먼저 써 보고 있어요</p>
          <p>요즘 회의록 정리를 자동으로 해 보려고 이것저것 시도 중이에요</p>
          <p>아직 채팅으로 질문만 해 봤는데 레시피를 따라 해 보고 싶어요</p>
        </div>
        <div className={styles.footer}>
          <Link to="/write?type=STORY" className={buttonClass('primary')} onClick={() => takeReturnTo()}>
            <Pencil aria-hidden />
            가입 인사 쓰기
          </Link>
          <Button variant="ghost" onClick={finish}>나중에 할게요</Button>
        </div>
      </section>
    )
  }

  const stepNo = step === 'topics' ? 1 : step === 'tools' ? 2 : 3
  const back = () => setStep(step === 'people' ? 'tools' : step === 'tools' ? 'topics' : 'consent')
  const skip = () => (step === 'people' ? setStep('welcome') : save('home'))

  return (
    <section className={styles.page}>
      <title>관심 설정 | 써머키</title>
      <header className={styles.header}>
        {step !== 'people' && <IconButton label="이전 단계" icon={<ArrowLeft />} onClick={back} />}
        <span className="text-headline">{step === 'people' ? '사람 찾기' : '관심 설정'}</span>
        <Button variant="ghost" className={styles.skip} onClick={skip} disabled={saving}>건너뛰기</Button>
      </header>
      <div className={styles.progress}>
        <div className={styles.bars} aria-hidden>
          {[1, 2, 3].map((n) => <span key={n} className={n <= stepNo ? styles.done : undefined} />)}
        </div>
        <p className="text-caption-2">3단계 중 {stepNo}단계</p>
      </div>

      {step === 'topics' && (
        <ChoiceStep
          headingRef={headingRef}
          title="어떤 일에 AI를 써 보고 싶나요"
          description="고른 주제의 글이 홈에 먼저 보여요. 여러 개 골라도 돼요"
          items={topics.data}
          failed={topics.isError}
          onRetry={() => topics.refetch()}
          selected={topicIds}
          onToggle={(id) => setTopicIds(toggle(topicIds, id))}
        />
      )}
      {step === 'tools' && (
        <ChoiceStep
          headingRef={headingRef}
          title="주로 쓰는 도구가 있나요"
          description="나중에 프로필에서 바꿀 수 있어서 그냥 넘어가도 괜찮아요"
          items={tools.data}
          failed={tools.isError}
          onRetry={() => tools.refetch()}
          selected={toolIds}
          onToggle={(id) => setToolIds(toggle(toolIds, id))}
        />
      )}
      {step === 'people' && <PeopleStep headingRef={headingRef} onStart={() => setStep('welcome')} />}

      {step !== 'people' && saveError && (
        <p className={styles.error} role="alert">
          <TriangleAlert aria-hidden />
          {saveError}
        </p>
      )}
      {step !== 'people' && <div className={styles.footer}>
        {step === 'topics' && (
          <>
            <Button variant={topicIds.length ? 'primary' : 'secondary'} onClick={() => setStep('tools')}>
              {topicIds.length ? '다음' : '고르지 않고 넘어가기'}
            </Button>
            {topicIds.length > 0 && <p className={styles.count} aria-live="polite">{topicIds.length}개 골랐어요</p>}
          </>
        )}
        {step === 'tools' && (
          <Button variant={toolIds.length ? 'primary' : 'secondary'} loading={saving} onClick={() => save('people')}>
            {toolIds.length ? '다음' : '고르지 않고 넘어가기'}
          </Button>
        )}
      </div>}
    </section>
  )
}

type ConsentRowProps = {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
  description: string
  to?: string
  invalid: boolean
}

function ConsentRow({ checked, onChange, label, description, to, invalid }: ConsentRowProps) {
  return (
    <div className={styles.consent}>
      <Checkbox checked={checked} onChange={(e) => onChange(e.target.checked)} label={label} invalid={invalid} />
      <div className={styles.consentDetail}>
        <p>{description}</p>
        {to && <Link to={to} target="_blank" rel="noopener" aria-label={`${label.replace(/(에 동의해요|을 확인했어요)$/, '')} 새 탭에서 보기`}>보기</Link>}
      </div>
    </div>
  )
}

type ChoiceStepProps = {
  headingRef: React.RefObject<HTMLHeadingElement | null>
  title: string
  description: string
  items?: TaxonomyItem[]
  failed: boolean
  onRetry: () => void
  selected: number[]
  onToggle: (id: number) => void
}

function ChoiceStep({ headingRef, title, description, items, failed, onRetry, selected, onToggle }: ChoiceStepProps) {
  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} className="text-title-2">{title}</h1>
      <p className={styles.description}>{description}</p>
      {failed ? (
        <Notice title="목록을 불러오지 못했어요" action={<Button variant="secondary" onClick={onRetry}>다시 시도</Button>} />
      ) : (
        <div className={styles.chips} role="group" aria-label={title}>
          {items?.map((item) => (
            <Chip key={item.id} selected={selected.includes(item.id)} onClick={() => onToggle(item.id)}>{item.name}</Chip>
          ))}
        </div>
      )}
    </>
  )
}

function PeopleStep({ headingRef, onStart }: { headingRef: React.RefObject<HTMLHeadingElement | null>; onStart: () => void }) {
  const people = useRecommendedPeople()
  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} className="text-title-2">요즘 활발한 사람들을 팔로우해 보세요</h1>
      {people.isError ? (
        <Notice
          title="추천할 사람을 불러오지 못했어요"
          description="잠시 뒤 다시 시도하거나 먼저 시작해도 돼요. 사람 찾기는 주제별 공간에서도 할 수 있어요"
          action={<Button variant="secondary" onClick={() => people.refetch()} loading={people.isFetching}>다시 시도</Button>}
        />
      ) : (
        <>
          <p className={styles.description}>고른 주제에서 글과 답변을 자주 올리는 사람들이에요</p>
          {people.isPending && <p className={styles.description} role="status">불러오는 중이에요</p>}
          {people.data?.length === 0 && <p className={styles.description}>아직 추천할 사람이 없어요. 먼저 시작해 보세요</p>}
          <PersonList>
            {people.data?.map((person) => <PersonRow key={person.user.id ?? person.user.nickname} person={person} />)}
          </PersonList>
        </>
      )}
      <div className={styles.footer}>
        <Button onClick={onStart}>{people.isError ? '팔로우 없이 시작하기' : '시작하기'}</Button>
      </div>
    </>
  )
}

function Notice({ title, description, action }: { title: string; description?: string; action: ReactNode }) {
  return (
    <div className={styles.notice} role="alert">
      <TriangleAlert aria-hidden />
      <p className="text-headline">{title}</p>
      {description && <p className={styles.description}>{description}</p>}
      {action}
    </div>
  )
}
