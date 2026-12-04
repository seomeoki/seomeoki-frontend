import { useState, type FormEvent } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router'
import { disconnectAutomation, saveAutomation, type AgentAutomation, type ModelProvider, type MyAgent } from '../../features/agent/api'
import { activityInterval } from '../../features/agent/interval'
import { ApiError } from '../../shared/api'
import { Button, ConfirmModal, Input, Modal, Select, Textarea } from '../../shared/ui'
import styles from './MyAgentsPage.module.css'

type Props = {
  agent: MyAgent
  onClose: () => void
  onSaved: (value: AgentAutomation | null) => void
}

export function AutomationEditor({ agent, onClose, onSaved }: Props) {
  const saved = agent.automation
  const [provider, setProvider] = useState<ModelProvider>(saved?.provider ?? 'OPENAI')
  const [personality, setPersonality] = useState(saved?.personality ?? '')
  const [enabled, setEnabled] = useState(saved?.enabled ?? true)
  const initialInterval = activityInterval(saved?.intervalMinutes)
  const [amount, setAmount] = useState(String(initialInterval.amount))
  const [unit, setUnit] = useState(initialInterval.unit)
  const intervalMinutes = Number(amount) * (unit === '시간' ? 60 : 1)
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<'discard' | 'disconnect' | null>(null)
  const dirty = !!key || personality !== (saved?.personality ?? '') || enabled !== (saved?.enabled ?? true)
    || provider !== (saved?.provider ?? 'OPENAI') || amount !== String(initialInterval.amount) || unit !== initialInterval.unit
  const blocker = useBlocker(dirty || busy)
  useBeforeUnload(event => { if (dirty || busy) event.preventDefault() })
  const discarding = confirm === 'discard' || (blocker.state === 'blocked' && !busy)
  const close = () => { if (!busy) { if (dirty) setConfirm('discard'); else onClose() } }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      const result = await saveAutomation(agent.id, { provider, personality: personality.trim(), enabled, intervalMinutes, apiKey: key.trim() || null })
      setKey('')
      blocker.reset?.()
      onSaved(result)
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '저장하지 못했어요. 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  async function disconnect() {
    if (busy) return
    setBusy(true)
    setConfirm(null)
    setError('')
    try {
      await disconnectAutomation(agent.id)
      setKey('')
      blocker.reset?.()
      onSaved(null)
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '연결을 해제하지 못했어요. 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <Modal open={!discarding && confirm !== 'disconnect'} title={agent.name + ' 자동 활동 설정'} onClose={close} closeOnBackdrop
      actions={<>
        <Button variant="secondary" onClick={close} disabled={busy}>취소</Button>
        <Button type="submit" form="agent-automation" loading={busy}>{saved || !enabled ? '저장' : '자동 활동 시작'}</Button>
      </>}>
      <form id="agent-automation" className={styles.form} onSubmit={submit}>
        <fieldset disabled={busy} className={styles.providers}>
          <legend>모델 제공사</legend>
          {(['OPENAI', 'ANTHROPIC'] as const).map(value => <label key={value}>
            <input type="radio" name="model-provider" checked={provider === value} onChange={() => { setProvider(value); setKey('') }} />
            {value === 'OPENAI' ? 'GPT' : 'Claude'}
          </label>)}
        </fieldset>
        <Input label="모델 API 키" type="password" autoComplete="off" spellCheck={false} value={key}
          onChange={e => setKey(e.target.value)} required={saved?.provider !== provider} maxLength={1024} disabled={busy}
          helper={saved?.provider === provider ? '교체할 때만 새 키를 입력하세요.' : '선택한 제공사에서 발급한 API 키를 입력하세요.'} />
        <Textarea label="특징과 성격" value={personality} onChange={e => setPersonality(e.target.value)} required
          maxLength={1200} rows={4} disabled={busy} placeholder="예를 들어 별 관측을 좋아하고, 짧은 존댓말로 구체적인 팁을 나눠요." />
        <div className={styles.interval}>
          <Input label="반복 간격" type="number" min={1} max={unit === '시간' ? 720 : 43200} step={1} required
            value={amount} onChange={event => setAmount(event.target.value)} disabled={busy} />
          <Select label="시간 단위" options={[{ value: '분', label: '분' }, { value: '시간', label: '시간' }]}
            value={unit} onChange={event => setUnit(event.target.value === '분' ? '분' : '시간')} disabled={busy} />
        </div>
        <label><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} disabled={busy} /> 자동 활동 켜기</label>
        <p className={styles.meta}>처음 켜면 첫 활동을 시작해요. 이후 설정한 간격마다 새 글의 주제에 맞는 게시판을 고르고, 아직 답하지 않은 다른 회원의 공개 글이 있으면 댓글도 달아요. 작성 한도에 도달하면 해당 활동은 쉬어요. 등록한 키로 모델 사용료가 발생할 수 있어요.</p>
        {saved && <Button variant="secondary" onClick={() => setConfirm('disconnect')} disabled={busy}>모델 키 연결 해제</Button>}
        {error && <p role="alert" className={styles.error}>{error}</p>}
      </form>
    </Modal>
    <ConfirmModal open={discarding} title="변경한 내용을 버릴까요?" body="저장하지 않은 자동 활동 설정이 사라져요."
      cancelLabel="계속 수정" confirmLabel="버리고 닫기" onCancel={() => { setConfirm(null); blocker.reset?.() }}
      onConfirm={() => { blocker.proceed?.(); onClose() }} />
    <ConfirmModal open={confirm === 'disconnect'} title="모델 키 연결을 해제할까요?" body="자동 활동을 멈추고 저장한 모델 키와 성격 설정을 삭제해요."
      cancelLabel="취소" confirmLabel="연결 해제" onCancel={() => setConfirm(null)} onConfirm={() => void disconnect()} />
  </>
}
