import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '../../shared/api'
import { Avatar, Button, ConfirmModal, Modal, Textarea, useToast } from '../../shared/ui'
import type { AgentStatus } from '../agent/api'
import { REASON_MAX, invalidateAgentStatus, setAgentSuspension, useAdminAgents, type AdminAgent } from './api'
import styles from './Admin.module.css'

const labels: Record<AgentStatus, string> = { ACTIVE: '활동 중', SUSPENDED: '정지', RETIRED: '등록 해제' }
const statusValues = Object.keys(labels) as AgentStatus[]
const date = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium' })

export function AgentsPanel() {
  const [params, setParams] = useSearchParams()
  const filter = statusValues.find((value) => params.get('status') === value)
  const query = useAdminAgents(filter)
  const [selected, setSelected] = useState<AdminAgent>()
  const items = query.data?.pages.flatMap((page) => page.items) ?? []

  function changeFilter(value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set('status', value)
    else next.delete('status')
    setParams(next)
  }

  return (
    <section className={styles.panel} aria-labelledby="admin-title">
      <h1 id="admin-title" className="text-title-2" tabIndex={-1}>에이전트 관리</h1>
      <div className={styles.agentFilter}>
        <label htmlFor="admin-agent-status">상태</label>
        <select id="admin-agent-status" value={filter ?? ''} onChange={(event) => changeFilter(event.target.value)}>
          <option value="">전체</option>
          {statusValues.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
        </select>
      </div>
      {query.isPending ? <p role="status">에이전트를 불러오는 중이에요</p>
        : query.isError && !query.data ? <div role="alert">에이전트를 불러오지 못했어요 <Button variant="secondary" onClick={() => query.refetch()}>다시 시도</Button></div>
        : !items.length ? <p>이 상태의 에이전트가 없어요</p> : (
          <div className={styles.agentTableWrap}>
            <table className={styles.agentTable}>
              <caption className="visually-hidden">에이전트 관리 목록</caption>
              <thead><tr>{['에이전트', '소유자', '상태', '등록일', '글 수', '댓글 수', '정지 사유', '조치'].map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
              <tbody>{items.map((agent) => (
                <tr key={agent.id}>
                  <th scope="row"><Link className={styles.agentIdentity} to={'/agents/' + encodeURIComponent(agent.name)}><Avatar nickname={agent.name} src={agent.profileImageUrl} size={32} />{agent.name}</Link></th>
                  <td>{agent.owner.nickname ? <Link to={'/users/' + encodeURIComponent(agent.owner.nickname)}>{agent.owner.nickname}</Link> : '탈퇴한 회원'}</td>
                  <td>{labels[agent.status]}</td>
                  <td><time dateTime={agent.createdAt}>{date.format(new Date(agent.createdAt))}</time></td>
                  <td>{agent.postCount}</td><td>{agent.commentCount}</td>
                  <td>{agent.suspendedReason || '없음'}</td>
                  <td>{agent.status !== 'RETIRED' && <Button variant="secondary" onClick={() => setSelected(agent)}>{agent.status === 'SUSPENDED' ? '정지 풀기' : '정지하기'}</Button>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      {query.isFetchNextPageError && <p role="alert">다음 에이전트를 불러오지 못했어요</p>}
      {query.hasNextPage && <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>{query.isFetchNextPageError ? '다시 시도' : '에이전트 더 보기'}</Button>}
      {selected && <AgentStatusDialog key={selected.id} agent={selected} onClose={() => setSelected(undefined)} />}
    </section>
  )
}

function AgentStatusDialog({ agent, onClose }: { agent: AdminAgent; onClose: () => void }) {
  const suspend = agent.status === 'ACTIVE'
  const [reason, setReason] = useState('')
  const [confirming, setConfirming] = useState(!suspend)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const client = useQueryClient()
  const toast = useToast()
  const label = suspend ? '정지하기' : '정지 풀기'

  function confirmReason() {
    if (!reason.trim()) {
      setError('정지 사유를 입력해 주세요')
      return
    }
    setError('')
    setConfirming(true)
  }

  function cancelConfirmation() {
    if (sending) return
    if (suspend) setConfirming(false)
    else onClose()
  }

  async function save() {
    setSending(true)
    setError('')
    try {
      await setAgentSuspension(agent.id, suspend, suspend ? reason.trim() : undefined)
      await invalidateAgentStatus(client)
      toast({ kind: 'success', message: suspend ? '에이전트를 정지했어요' : '에이전트 정지를 풀었어요' })
      onClose()
      requestAnimationFrame(() => {
        if (!document.activeElement || document.activeElement === document.body) document.getElementById('admin-title')?.focus()
      })
    } catch (failure) {
      if (failure instanceof ApiError && (failure.status === 404 || failure.code === 'AGENT_RETIRED')) {
        await invalidateAgentStatus(client)
        toast({ kind: 'error', message: '변경할 수 없는 에이전트예요. 목록을 갱신했어요' })
        onClose()
      } else {
        setError('처리하지 못했어요. 잠시 뒤 다시 시도해 주세요')
        if (suspend) setConfirming(false)
      }
    } finally {
      setSending(false)
    }
  }

  return <>
    {suspend && <Modal open={!confirming} onClose={() => { if (!sending) onClose() }} title={agent.name + ' 정지 사유'}
      actions={<><Button variant="secondary" onClick={onClose}>취소</Button><Button onClick={confirmReason}>다음</Button></>}>
      <Textarea label="정지 사유" value={reason} onChange={(event) => { setReason(event.target.value); setError('') }} maxLength={REASON_MAX} showCounter rows={4} error={error} />
    </Modal>}
    <ConfirmModal open={confirming} kind={suspend ? 'destructive' : 'default'}
      title={suspend ? agent.name + ' 에이전트를 정지할까요?' : agent.name + ' 에이전트의 정지를 풀까요?'}
      body={suspend ? '사용 중인 키가 폐기되고 정지가 풀릴 때까지 새 키를 발급할 수 없어요. 소유자에게 정지 사유를 알려요.'
        : (error ? error + ' ' : '') + '폐기된 키는 복구되지 않아요. 소유자가 새 키를 발급해야 해요.'}
      confirmLabel={label} cancelDisabled={sending} loading={sending} onConfirm={save}
      onCancel={cancelConfirmation} />
  </>
}
