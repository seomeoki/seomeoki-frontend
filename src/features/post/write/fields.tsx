import { useRef, useState } from 'react'
import { ImageIcon, Minus, Plus, RotateCcw, TriangleAlert, X } from 'lucide-react'
import { ApiError, IMAGE_TYPES, checkImage, uploadImage } from '../../../shared/api'
import { Button } from '../../../shared/ui'
import type { TaxonomyItem } from '../../topic/api'
import { LIMITS, type FormErrors, type ToolRow } from './form'
import styles from './PostForm.module.css'
import { ToolRequest } from './ToolRequest'

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return <p id={`${id}-error`} className={styles.error} role="alert"><TriangleAlert aria-hidden />{message}</p>
}

// 태그는 Enter나 쉼표로 넣고 빈 칸에서 Backspace로 지운다. 앞의 #은 뗀다
export function TagInput({ tags, onChange, error }: { tags: string[]; onChange: (tags: string[]) => void; error?: string }) {
  const [text, setText] = useState('')
  const [local, setLocal] = useState<string>()
  const message = local ?? error

  function add() {
    const tag = text.trim().replace(/^#+/, '').trim()
    if (!tag) return
    if (tags.length >= LIMITS.tags) {
      setLocal(`태그는 ${LIMITS.tags}개까지 넣을 수 있어요. 하나를 빼고 넣어 주세요`)
      return
    }
    if (tag.length > LIMITS.tag) {
      setLocal(`태그 하나는 ${LIMITS.tag}자까지 쓸 수 있어요`)
      return
    }
    if (!tags.includes(tag)) onChange([...tags, tag])
    setText('')
    setLocal(undefined)
  }

  return (
    <div className={styles.field}>
      <div className={styles.labelRow}>
        <label htmlFor="tags" className={styles.label}>태그 (선택)</label>
        <span className={styles.count}>{tags.length}/{LIMITS.tags}</span>
      </div>
      <div className={`${styles.tagBox} ${message ? styles.invalid : ''}`}>
        {tags.map((tag) => (
          <span key={tag} className={styles.tag}>
            {tag}
            <button type="button" aria-label={`${tag} 태그 빼기`} onClick={() => onChange(tags.filter((t) => t !== tag))}><X aria-hidden /></button>
          </span>
        ))}
        <input
          id="tags"
          value={text}
          placeholder="태그를 쓰고 Enter"
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? 'tags-error' : 'tags-help'}
          onChange={(e) => {
            setText(e.target.value)
            setLocal(undefined)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              add()
            } else if (e.key === 'Backspace' && !text && tags.length) {
              onChange(tags.slice(0, -1))
            }
          }}
          onBlur={add}
        />
      </div>
      {message ? <FieldError id="tags" message={message} /> : <p id="tags-help" className={styles.help}>검색에 쓰일 낱말을 5개까지 넣어 주세요</p>}
    </div>
  )
}

type Upload = { key: string; name: string; size: number; url?: string; error?: string; file?: File }

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)}MB`

// 이미지는 고르는 즉시 올리고 실패한 것은 다시 올리거나 뺄 수 있다
export function ImagesField({ label, help, urls, onChange, error }: { label: string; help: string; urls: string[]; onChange: (urls: string[]) => void; error?: string }) {
  const [pending, setPending] = useState<Upload[]>([])
  const fileRef = useRef<HTMLInputElement>(null)
  const latest = useRef(urls)
  latest.current = urls

  async function upload(item: Upload) {
    setPending((list) => list.map((p) => (p.key === item.key ? { ...p, error: undefined } : p)))
    try {
      const url = await uploadImage(item.file!)
      latest.current = [...latest.current, url]
      onChange(latest.current)
      setPending((list) => list.filter((p) => p.key !== item.key))
    } catch (e) {
      setPending((list) => list.map((p) => (p.key === item.key ? { ...p, error: e instanceof ApiError ? e.message : '이미지를 올리지 못했어요' } : p)))
    }
  }

  function choose(files: FileList | null) {
    if (!files) return
    const room = LIMITS.images - urls.length - pending.length
    const picked = [...files].slice(0, Math.max(0, room))
    const items = picked.map((file) => ({ key: crypto.randomUUID(), name: file.name, size: file.size, file, error: checkImage(file) ?? undefined }))
    setPending((list) => [...list, ...items])
    items.filter((i) => !i.error).forEach(upload)
    if (fileRef.current) fileRef.current.value = ''
  }

  const full = urls.length + pending.length >= LIMITS.images

  return (
    <div className={styles.field}>
      <div className={styles.labelRow}>
        <span id="images-label" className={styles.label}>{label}</span>
        <span className={styles.count}>{urls.length}/{LIMITS.images}</span>
      </div>
      <ul className={styles.images} aria-labelledby="images-label">
        {urls.map((url, i) => (
          <li key={url} className={styles.imageRow}>
            <img src={url} alt="" />
            <span>이미지 {i + 1}</span>
            <button type="button" className={styles.iconButton} aria-label={`이미지 ${i + 1} 빼기`} onClick={() => onChange(urls.filter((u) => u !== url))}><X aria-hidden /></button>
          </li>
        ))}
        {pending.map((p) => (
          <li key={p.key} className={`${styles.imageRow} ${p.error ? styles.imageFailed : ''}`}>
            <span className={styles.placeholder}><ImageIcon aria-hidden /></span>
            <span>
              <span className="text-body-2-strong">{p.name}</span>
              <span className={p.error ? styles.errorText : styles.help}>{p.error ?? `${mb(p.size)} 올리는 중`}</span>
            </span>
            {p.error && p.file && !checkImage(p.file) && (
              <button type="button" className={styles.iconButton} aria-label={`${p.name} 다시 올리기`} onClick={() => upload(p)}><RotateCcw aria-hidden /></button>
            )}
            {p.error && <button type="button" className={styles.iconButton} aria-label={`${p.name} 빼기`} onClick={() => setPending((list) => list.filter((x) => x.key !== p.key))}><X aria-hidden /></button>}
          </li>
        ))}
      </ul>
      <Button id="images" variant="secondary" icon={<Plus aria-hidden />} disabled={full} onClick={() => fileRef.current?.click()} aria-describedby={error ? 'images-error' : 'images-help'}>
        이미지 고르기
      </Button>
      <input ref={fileRef} type="file" hidden multiple accept={IMAGE_TYPES.join(',')} aria-label={`${label} 파일`} onChange={(e) => choose(e.target.files)} />
      {error ? <FieldError id="images" message={error} /> : <p id="images-help" className={styles.help}>{help}</p>}
    </div>
  )
}

// 도구와 모델 이름. 모델은 글자로 적는다
export function ToolsField({ rows, tools, required, requireModel, onChange, errors }: { rows: ToolRow[]; tools: TaxonomyItem[]; required: boolean; requireModel: boolean; onChange: (rows: ToolRow[]) => void; errors: FormErrors }) {
  const list = rows.length ? rows : [{ toolId: null, modelName: '' }]
  const error = errors.tools
  const set = (i: number, row: ToolRow) => onChange(list.map((r, j) => (j === i ? row : r)))
  return (
    <fieldset className={styles.fieldset} aria-describedby={error ? 'tools-error' : undefined}>
      <legend className={styles.label}>{required ? '도구와 모델' : '도구와 모델 (선택)'}</legend>
      {list.map((row, i) => (
        <div key={i} className={styles.toolRow}>
          <select
            id={i === 0 ? 'tools' : undefined}
            className={styles.select}
            aria-label={`도구 ${i + 1}`}
            aria-invalid={error && i === 0 ? true : undefined}
            value={row.toolId ?? ''}
            onChange={(e) => set(i, { ...row, toolId: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">도구를 골라 주세요</option>
            {tools.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <input
            id={`model-${i}`}
            className={styles.input}
            aria-label={requireModel ? `도구 ${i + 1}의 모델명` : `도구 ${i + 1}의 모델이나 요금제`}
            aria-required={requireModel && row.toolId !== null || undefined}
            aria-invalid={errors[`model-${i}`] ? true : undefined}
            aria-describedby={errors[`model-${i}`] ? `model-${i}-error` : undefined}
            placeholder={requireModel ? '모델명 (필수)' : '모델이나 요금제 (선택)'}
            maxLength={LIMITS.model}
            value={row.modelName}
            onChange={(e) => set(i, { ...row, modelName: e.target.value })}
          />
          {list.length > 1 && (
            <button type="button" className={styles.iconButton} aria-label={`도구 ${i + 1} 빼기`} onClick={() => onChange(list.filter((_, j) => j !== i))}><Minus aria-hidden /></button>
          )}
          <FieldError id={`model-${i}`} message={errors[`model-${i}`]} />
        </div>
      ))}
      {list.length < LIMITS.tools && <Button variant="ghost" className={styles.addButton} icon={<Plus aria-hidden />} onClick={() => onChange([...list, { toolId: null, modelName: '' }])}>도구 더하기</Button>}
      <FieldError id="tools" message={error} />
      <ToolRequest tools={tools} />
    </fieldset>
  )
}

// 단계별 프롬프트. 줄을 더하고 뺀다
export function StepsField({ steps, onChange, error }: { steps: string[]; onChange: (steps: string[]) => void; error?: string }) {
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.label}>진행 단계 (선택)</legend>
      <p className={styles.help}>프롬프트 다음에 이어서 보낼 말을 단계마다 적어 주세요</p>
      <ol className={styles.steps}>
        {steps.map((step, i) => (
          <li key={i} className={styles.stepRow}>
            <textarea id={i === 0 ? 'steps' : undefined} className={styles.textarea} aria-label={`${i + 1}단계`} rows={2} maxLength={LIMITS.step} value={step} onChange={(e) => onChange(steps.map((s, j) => (j === i ? e.target.value : s)))} />
            <button type="button" className={styles.iconButton} aria-label={`${i + 1}단계 빼기`} onClick={() => onChange(steps.filter((_, j) => j !== i))}><Minus aria-hidden /></button>
          </li>
        ))}
      </ol>
      {steps.length < LIMITS.steps && <Button variant="ghost" className={styles.addButton} icon={<Plus aria-hidden />} onClick={() => onChange([...steps, ''])}>단계 더하기</Button>}
      <FieldError id="steps" message={error} />
    </fieldset>
  )
}

// 프롬프트 입력. 고른 글자를 {{ }} 빈칸으로 바꾼다
export function PromptField({ value, onChange, error }: { value: string; onChange: (value: string) => void; error?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [selected, setSelected] = useState('')

  function track() {
    const area = ref.current
    if (area) setSelected(area.value.slice(area.selectionStart, area.selectionEnd).trim())
  }

  function makeBlank() {
    const area = ref.current
    if (!area) return
    const { selectionStart: start, selectionEnd: end } = area
    const word = area.value.slice(start, end).trim() || '빈칸'
    const token = `{{${word}}}`
    onChange(area.value.slice(0, start) + token + area.value.slice(end))
    setSelected('')
    requestAnimationFrame(() => {
      area.focus()
      area.setSelectionRange(start + token.length, start + token.length)
    })
  }

  return (
    <div className={styles.field}>
      <div className={styles.labelRow}>
        <label htmlFor="prompt" className={styles.label}>프롬프트</label>
        <span className={styles.count}>필수</span>
      </div>
      <textarea
        id="prompt"
        ref={ref}
        className={`${styles.textarea} ${styles.mono}`}
        rows={6}
        maxLength={LIMITS.prompt}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'prompt-error' : 'prompt-help'}
        onChange={(e) => {
          onChange(e.target.value)
          track()
        }}
        onSelect={track}
      />
      <div className={styles.blankBar}>
        <span className={styles.help}>{selected ? `고른 글자 ${selected.slice(0, 20)}` : '바꿔 넣을 부분을 고르세요'}</span>
        <Button variant="secondary" icon={<Plus aria-hidden />} onMouseDown={(e) => e.preventDefault()} onClick={makeBlank}>빈칸으로 만들기</Button>
      </div>
      {error ? <FieldError id="prompt" message={error} /> : <p id="prompt-help" className={styles.help}>읽는 사람이 바꿔 넣을 부분은 {'{{과목}}'}처럼 빈칸으로 두면 입력칸이 생겨요</p>}
    </div>
  )
}
