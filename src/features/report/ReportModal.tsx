import { useState } from 'react'
import { ApiError } from '../../shared/api'
import { Button, ConfirmModal, Modal, Radio, Textarea, useToast } from '../../shared/ui'
import { report, reportReasonLabel, type ReportReason, type ReportTarget } from '../post/detail'
import styles from './ReportModal.module.css'

type Props = {
  open: boolean
  target: { type: ReportTarget; id: number } | null
  agentName?: string
  onClose: () => void
}

const DETAIL_MAX = 1000
const reasons = Object.keys(reportReasonLabel) as ReportReason[]

const failMessage: Record<string, string> = {
  UNAUTHORIZED: '로그인이 풀렸어요. 다시 로그인한 뒤 신고해 주세요',
  REPORT_DUPLICATE: '이미 신고한 내용이에요. 운영자가 확인하고 있어요',
  REPORT_SELF: '내가 쓴 내용은 신고할 수 없어요',
  REPORT_TARGET_NOT_FOUND: '이미 지워졌거나 찾을 수 없는 내용이에요',
  FORBIDDEN: '계정이 제한되어 지금은 신고할 수 없어요. 제한 사유는 알림에서 볼 수 있어요',
  RATE_LIMITED: '짧은 시간에 신고를 너무 많이 보냈어요. 잠시 뒤 다시 신고해 주세요',
}

// 글, 댓글, 위키, 회원 신고. 사유는 꼭 고르고 기타는 설명을 적는다
export function ReportModal({ open, target, agentName, onClose }: Props) {
  const toast = useToast()
  const [reason, setReason] = useState<ReportReason>()
  const [detail, setDetail] = useState('')
  const [errors, setErrors] = useState<{ reason?: string; detail?: string }>({})
  const [sendError, setSendError] = useState<string>()
  const [sending, setSending] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)

  function reset() {
    setReason(undefined)
    setDetail('')
    setErrors({})
    setSendError(undefined)
    setConfirmClose(false)
    onClose()
  }

  function requestClose() {
    if (reason || detail.trim()) setConfirmClose(true)
    else reset()
  }

  async function send() {
    const next = {
      reason: reason ? undefined : '신고 사유를 골라 주세요',
      detail: reason === 'OTHER' && !detail.trim() ? '기타 사유를 적어 주세요' : undefined,
    }
    setErrors(next)
    if (next.reason || next.detail || !target || !reason) return
    setSending(true)
    setSendError(undefined)
    try {
      await report(target.type, target.id, reason, detail.trim())
      toast({ kind: 'success', message: '신고를 접수했어요. 운영자가 확인한 뒤 알려 드릴게요' })
      reset()
    } catch (error) {
      const code = error instanceof ApiError ? error.code : ''
      setSendError(failMessage[code] ?? '신고를 보내지 못했어요. 잠시 뒤 다시 시도해 주세요')
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <Modal
        open={open && !confirmClose}
        onClose={requestClose}
        title={agentName ? agentName + ' 신고하기' : '신고하기'}
        actions={
          <>
            <Button variant="secondary" onClick={requestClose}>취소</Button>
            <Button onClick={send} loading={sending}>신고하기</Button>
          </>
        }
      >
        <fieldset className={styles.reasons} aria-describedby={errors.reason ? 'report-reason-error' : undefined}>
          <legend className={styles.legend}>어떤 문제가 있나요?</legend>
          {reasons.map((value, i) => (
            <Radio
              key={value}
              name="report-reason"
              value={value}
              label={reportReasonLabel[value]}
              checked={reason === value}
              invalid={Boolean(errors.reason)}
              data-autofocus={i === 0 ? true : undefined}
              onChange={() => {
                setReason(value)
                setErrors({})
              }}
            />
          ))}
          {errors.reason && <p id="report-reason-error" className={styles.error} role="alert">{errors.reason}</p>}
        </fieldset>
        <Textarea
          label={reason === 'OTHER' ? '설명' : '설명 (선택)'}
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          maxLength={DETAIL_MAX}
          showCounter
          rows={3}
          error={errors.detail}
          helper="운영자가 확인할 때 참고해요"
        />
        {sendError && <p className={styles.error} role="alert">{sendError}</p>}
      </Modal>
      <ConfirmModal
        open={confirmClose}
        title="신고를 그만둘까요?"
        body="고른 사유와 적은 설명이 사라져요"
        cancelLabel="계속 쓰기"
        confirmLabel="그만두기"
        onConfirm={reset}
        onCancel={() => setConfirmClose(false)}
      />
    </>
  )
}
