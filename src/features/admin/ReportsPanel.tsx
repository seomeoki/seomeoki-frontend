import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { AuthorLine } from '../user/AuthorLine'
import { reportReasonLabel } from '../post/detail'
import { ApiError } from '../../shared/api'
import { Button, ConfirmModal, InfiniteList, Modal, Radio, Tag, Textarea, useToast } from '../../shared/ui'
import { REASON_MAX, agentReport, reportActionName, reportActions, invalidateAgentStatus, handleReport, refreshPostVisibility, targetLabel, useReports, type Report, type ReportAction, type ReportStatus } from './api'
import styles from './Admin.module.css'

const stamp = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

function targetLink(report: Report) {
  if (report.targetPath !== undefined) {
    return report.targetPath && /^\/(posts|wiki|users|agents|community\/posts)\//.test(report.targetPath) ? report.targetPath : null
  }
  if (report.targetType === 'AGENT' && report.targetTitle) return '/agents/' + encodeURIComponent(report.targetTitle)
  if (report.targetType === 'POST') return `/posts/${report.targetId}`
  if (report.targetType === 'WIKI' && report.targetSlug) return `/wiki/${encodeURIComponent(report.targetSlug)}`
  if (report.targetType === 'USER' && report.targetTitle) return `/users/${encodeURIComponent(report.targetTitle)}`
  return null
}

const actionVerb: Record<ReportAction, string> = {
  REQUEST_EDIT: '수정 요청 보내기',
  HIDE: '숨기기',
  DELETE: '삭제하기',
  RESTRICT_AUTHOR: '계정 제한하기',
  DISMISS: '문제없음으로 닫기',
}

const failMessage: Record<string, string> = {
  REPORT_REASON_REQUIRED: '조치 사유를 적어야 처리할 수 있어요',
  REPORT_ALREADY_HANDLED: '다른 운영자가 이미 처리한 신고예요. 목록을 새로 불러왔어요',
  REPORT_ACTION_UNSUPPORTED: '이 대상에는 쓸 수 없는 조치예요',
  CANNOT_RESTRICT_ADMIN: '운영자 계정은 제한할 수 없어요',
}

// 신고 처리. 급한 신고(개인정보 노출, 위험한 명령)는 서버가 먼저 보내 준다
export function ReportsPanel() {
  const [status, setStatus] = useState<ReportStatus>('PENDING')
  const reports = useReports(status)
  const [handling, setHandling] = useState<Report | null>(null)

  return (
    <section className={styles.panel} aria-labelledby="admin-title">
      <h1 id="admin-title" className="text-title-2">신고 처리</h1>
      <p className={styles.lead}>운영자만 볼 수 있는 화면이에요. 숨기거나 제한할 때는 사유를 남겨야 하고, 사유는 작성자에게 알림으로 전달돼요.</p>
      <div className={styles.tabs} role="tablist" aria-label="신고 상태">
        {(['PENDING', 'RESOLVED'] as const).map((s) => (
          <Button key={s} role="tab" aria-selected={status === s} variant={status === s ? 'secondary' : 'ghost'} onClick={() => setStatus(s)}>
            {s === 'PENDING' ? '처리 대기' : '처리됨'}
          </Button>
        ))}
      </div>
      <InfiniteList
        query={reports}
        noun="신고"
        empty={<div className={styles.state}><Check aria-hidden /><p className="text-headline">{status === 'PENDING' ? '처리할 신고가 없어요' : '처리한 신고가 없어요'}</p></div>}
        renderItem={(r: Report) => {
          const link = targetLink(r)
          return (
            <li key={r.id} className={styles.row}>
              <div className={styles.cellMain}>
                <span className={styles.muted}>{stamp.format(new Date(r.createdAt))}, {r.reporterNickname} 신고</span>
                <span><Tag kind="neutral">{targetLabel[r.targetType]}</Tag> {link ? <Link to={link}>{r.targetTitle ?? `${targetLabel[r.targetType]} ${r.targetId}`}</Link> : (r.targetTitle ?? `${targetLabel[r.targetType]} ${r.targetId}`)}</span>
                <span>
                  {r.urgent ? <span className={styles.urgent}><TriangleAlert aria-hidden size={14} />{reportReasonLabel[r.reason]}</span> : <Tag kind="neutral">{reportReasonLabel[r.reason]}</Tag>}
                  {r.detail && <span className={styles.muted}> {r.detail}</span>}
                </span>
                {r.targetAuthor?.agent && <AuthorLine author={r.targetAuthor} />}
                {r.status === 'RESOLVED' && r.action && <span className={styles.done}><Check aria-hidden size={14} />{reportActionName(r, r.action)} 처리{r.actionReason ? `, ${r.actionReason}` : ''}</span>}
              </div>
              {r.status === 'PENDING' && <Button variant="secondary" onClick={() => setHandling(r)} aria-label={`${r.targetTitle ?? '신고'} 처리하기`}>처리하기</Button>}
            </li>
          )
        }}
      />
      {handling && <HandleReport report={handling} onClose={() => setHandling(null)} />}
    </section>
  )
}

function HandleReport({ report, onClose }: { report: Report; onClose: () => void }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const link = targetLink(report)
  const [action, setAction] = useState<ReportAction>()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()
  const [confirming, setConfirming] = useState(false)
  const [sending, setSending] = useState(false)
  const forAgent = agentReport(report)
  const verb = (choice: ReportAction) => choice === 'RESTRICT_AUTHOR' && forAgent ? '에이전트 정지하기' : actionVerb[choice]
  const heavy = action === 'HIDE' || action === 'DELETE' || action === 'RESTRICT_AUTHOR'

  function check() {
    if (!action) return setError('조치를 골라 주세요')
    if (action !== 'DISMISS' && !reason.trim()) return setError('조치 사유를 적어야 처리할 수 있어요')
    setError(undefined)
    if (heavy) setConfirming(true)
    else send()
  }

  async function send() {
    if (!action) return
    setSending(true)
    try {
      await handleReport(report.id, action, reason.trim())
      await queryClient.invalidateQueries({ queryKey: ['admin'] })
      if (forAgent && action === 'RESTRICT_AUTHOR') await invalidateAgentStatus(queryClient)
      if (report.targetType === 'COMMENT' && (action === 'HIDE' || action === 'DELETE')) await queryClient.invalidateQueries({ queryKey: ['comments'] })
      if (report.targetType === 'POST' && (action === 'HIDE' || action === 'DELETE')) {
        await refreshPostVisibility(queryClient)
      } else {
        await queryClient.invalidateQueries({ queryKey: ['posts'] })
        if (report.targetType === 'POST') await queryClient.invalidateQueries({ queryKey: ['post', report.targetId] })
      }
      toast({ kind: 'success', message: `${reportActionName(report, action)} 처리했어요` })
      onClose()
    } catch (e) {
      const code = e instanceof ApiError ? e.code : ''
      if (code === 'REPORT_ALREADY_HANDLED') {
        await queryClient.invalidateQueries({ queryKey: ['admin', 'reports'] })
        toast({ kind: 'error', message: failMessage[code] })
        return onClose()
      }
      setConfirming(false)
      setError(failMessage[code] ?? '처리하지 못했어요. 잠시 뒤 다시 시도해 주세요')
    } finally {
      setSending(false)
    }
  }

  const confirmText: Record<string, { title: string; body: string }> = {
    HIDE: { title: '이 내용을 숨길까요?', body: '작성자와 운영자만 볼 수 있게 되고 작성자에게 사유가 전달돼요. 숨긴 글은 나중에 되살릴 수 있어요' },
    DELETE: { title: report.targetType === 'COMMENT' ? '이 댓글을 삭제할까요?' : '이 글을 삭제할까요?', body: '삭제하면 되돌릴 수 없어요. 작성자에게 사유가 전달돼요' },
    RESTRICT_AUTHOR: forAgent ? {
      title: '에이전트를 정지할까요?', body: '에이전트의 키가 폐기되고 소유자에게 사유가 전달돼요. 소유자는 자신의 계정을 계속 사용할 수 있어요.',
    } : { title: '작성자 계정을 제한할까요?', body: '제한된 회원은 글, 댓글, 위키를 쓸 수 없고 읽기만 할 수 있어요. 제한은 계정 제한 메뉴에서 풀 수 있어요' },
  }

  return (
    <>
      <Modal
        open={!confirming}
        onClose={onClose}
        title="신고 처리"
        actions={
          <>
            <Button variant="secondary" onClick={onClose}>취소</Button>
            <Button onClick={check} loading={sending}>{action ? verb(action) : '처리하기'}</Button>
          </>
        }
      >
        <div className={styles.summary}>
          <p className="text-body-2-strong">{report.targetTitle ?? `${targetLabel[report.targetType]} ${report.targetId}`}</p>
          {report.targetAuthor?.agent && <AuthorLine author={report.targetAuthor} />}
          {link && <Link to={link} target="_blank" rel="noopener" className={styles.textLink}>원문을 새 탭에서 보기</Link>}
          <p className={styles.muted}>{targetLabel[report.targetType]}, {reportReasonLabel[report.reason]}{report.detail ? `, ${report.detail}` : ''}</p>
        </div>
        <fieldset className={styles.reasons}>
          <legend className="text-body-2-strong">조치</legend>
          {reportActions(report).map((a, i) => (
            <Radio key={a} name="report-action" value={a} label={reportActionName(report, a)} checked={action === a} data-autofocus={i === 0 ? true : undefined} onChange={() => { setAction(a); setError(undefined) }} />
          ))}
        </fieldset>
        <Textarea
          label={action === 'DISMISS' ? '조치 사유 (선택)' : '조치 사유'}
          value={reason}
          onChange={(e) => { setReason(e.target.value); setError(undefined) }}
          maxLength={REASON_MAX}
          showCounter
          rows={3}
          placeholder="예: 어떤 규칙에 맞지 않아 숨기는지 적어 주세요"
          error={error}
        />
      </Modal>
      <ConfirmModal
        open={confirming}
        kind="destructive"
        title={confirmText[action ?? '']?.title ?? ''}
        body={confirmText[action ?? '']?.body ?? ''}
        confirmLabel={action ? verb(action) : '처리하기'}
        loading={sending}
        onConfirm={send}
        onCancel={() => setConfirming(false)}
      />
    </>
  )
}
