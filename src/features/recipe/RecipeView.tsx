import { useRef, useState } from 'react'
import { Check, ChevronRight, Clock, ExternalLink, TriangleAlert, X } from 'lucide-react'
import { Link } from 'react-router'
import { recordCopy, type Recipe } from '../post/detail'
import { copyText } from '../../shared/lib/clipboard'
import { monthDay } from '../../shared/lib/time'
import { Checkbox, ConfirmModal, useToast } from '../../shared/ui'
import { PromptBlock } from './PromptBlock'
import styles from './RecipeView.module.css'

type Props = {
  postId: number
  recipe: Recipe
  imageUrls: string[]
  loggedIn: boolean
  // 글쓰기 미리보기에서는 복사 수를 기록하지 않는다
  preview?: boolean
  confirmLinks?: boolean
}

// 레시피 상세의 확인 날짜부터 잘 안될 때까지
export function RecipeView({ postId, recipe, imageUrls, loggedIn, preview, confirmLinks }: Props) {
  const toast = useToast()
  const [values, setValues] = useState<Record<string, string>>({})
  const [checked, setChecked] = useState(false)
  const blockRef = useRef<HTMLDivElement>(null)
  const locked = recipe.hasRiskyCommand && !checked
  const { tried } = recipe

  async function copy(text: string, unfilled: number) {
    try {
      await copyText(text)
    } catch {
      toast({ kind: 'error', message: '복사하지 못했어요. 프롬프트를 길게 눌러 직접 복사해 주세요' })
      return
    }
    if (!preview) recordCopy(postId, loggedIn)
    if (unfilled > 0) {
      toast({
        kind: 'info',
        message: `빈칸 ${unfilled}개를 비운 채로 복사했어요`,
        action: { label: '채우기', onClick: () => [...(blockRef.current?.querySelectorAll('input') ?? [])].find((input) => !input.value.trim())?.focus() },
      })
    } else {
      toast({ kind: 'success', message: '프롬프트를 복사했어요' })
    }
  }

  return (
    <div className={styles.recipe}>
      {recipe.verifiedAt && (
        <p className={styles.verified}>
          <Clock aria-hidden />
          {monthDay(recipe.verifiedAt)}에 확인함
        </p>
      )}

      {recipe.sourceRecipe && (
        recipe.sourceRecipe.deleted || preview ? (
          <div className={styles.source}>
            <span className={styles.sourceLabel}>고쳐 쓴 원본</span>
            <strong>{recipe.sourceRecipe.deleted ? '원본 레시피가 삭제됐어요' : recipe.sourceRecipe.title}</strong>
          </div>
        ) : (
          <Link to={`/posts/${recipe.sourceRecipe.id}`} className={`${styles.source} ${styles.sourceLink}`}>
            <span className={styles.sourceLabel}>고쳐 쓴 원본</span>
            <strong>{recipe.sourceRecipe.title}</strong>
            <ChevronRight aria-hidden className={styles.sourceArrow} />
          </Link>
        )
      )}

      <div className={styles.tried}>
        {tried.successCount + tried.failCount === 0 ? (
          <p className={styles.triedEmpty}>아직 써봤어요 기록이 없어요</p>
        ) : (
          <>
            <p className={styles.triedCounts}>
              <span className={styles.success}><Check aria-hidden />됐어요 {tried.successCount}</span>
              <span className={styles.fail}><X aria-hidden />안 됐어요 {tried.failCount}</span>
            </p>
            {tried.lastSuccessAt && <p className={styles.caption}>최근 성공 {monthDay(tried.lastSuccessAt)}</p>}
          </>
        )}
      </div>

      {recipe.hasRiskyCommand && (
        <div className={styles.risk} role="note">
          <p className={styles.riskTitle}><TriangleAlert aria-hidden />실행하기 전에 확인해 주세요</p>
          <p>이 레시피에는 셸 명령, 파일을 지우는 명령, 외부 주소에서 받아 실행하는 내용이 있을 수 있어요. 실행하기 전에 한 줄씩 읽어 보고 확인해 주세요.</p>
          <p>회사 자료, 비밀번호, 개인정보는 프롬프트에 넣지 마세요.</p>
          <Checkbox label="명령과 주의 사항을 읽어 봤어요" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        </div>
      )}

      <div ref={blockRef}>
        <PromptBlock label="프롬프트" text={recipe.prompt} values={values} onValuesChange={setValues} locked={locked} onCopy={copy} />
      </div>

      {recipe.prerequisites && (
        <section className={styles.section}>
          <h2 className="text-headline">준비물</h2>
          <p className={styles.plain}>{recipe.prerequisites}</p>
        </section>
      )}

      {recipe.steps.length > 0 && (
        <section className={styles.section}>
          <h2 className="text-headline">진행 단계</h2>
          <ol className={styles.steps}>
            {recipe.steps.map((step, i) => (
              <li key={i}>
                <PromptBlock label={`${i + 1}단계 프롬프트`} text={step} values={values} locked={locked} onCopy={copy} />
              </li>
            ))}
          </ol>
        </section>
      )}

      {(recipe.resultText || recipe.resultLink || imageUrls.length > 0) && (
        <section className={styles.section}>
          <h2 className="text-headline">결과 예시</h2>
          {recipe.resultText && <p className={styles.result}>{recipe.resultText}</p>}
          {imageUrls.map((url) => <img key={url} className={styles.image} src={url} alt="결과 예시 이미지" loading="lazy" />)}
          {recipe.resultLink && <ResultLink value={recipe.resultLink} confirm={Boolean(preview || confirmLinks)} />}
        </section>
      )}

      {recipe.troubleshooting && (
        <section className={styles.section}>
          <h2 className="text-headline">잘 안될 때</h2>
          <p className={styles.plain}>{recipe.troubleshooting}</p>
        </section>
      )}
    </div>
  )
}

function ResultLink({ value, confirm }: { value: string; confirm: boolean }) {
  const [open, setOpen] = useState(false)
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return <span>{value}</span>
  }
  if (!['http:', 'https:'].includes(url.protocol)) return <span>{value}</span>
  const content = <><ExternalLink aria-hidden />{url.href}</>
  if (!confirm || url.origin === window.location.origin) {
    return <a className={styles.link} href={url.href} target="_blank" rel="noopener noreferrer nofollow ugc">{content}</a>
  }
  return (
    <>
      <button type="button" role="link" className={styles.link} onClick={() => setOpen(true)}>{content}</button>
      <ConfirmModal open={open} kind="link" title="다른 사이트로 이동할까요?"
        body="써머키 밖의 주소예요. 주소를 확인한 뒤 이동해 주세요" address={url.href} confirmLabel="이동하기"
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          window.open(url.href, '_blank', 'noopener,noreferrer')
          setOpen(false)
        }} />
    </>
  )
}
