import { useId, useState } from 'react'
import { ApiError, api } from '../../../shared/api'
import { Button, Input, Modal, useToast } from '../../../shared/ui'
import type { TaxonomyItem } from '../../topic/api'
import styles from './PostForm.module.css'

export function ToolRequest({ tools }: { tools: TaxonomyItem[] }) {
  const formId = useId()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  async function send() {
    const value = name.trim()
    if (sending) return
    if (!value || tools.some((tool) => tool.name.toLowerCase() === value.toLowerCase())) {
      setError(value ? '이미 목록에 있는 도구예요' : '도구 이름을 입력해 주세요')
      document.getElementById(formId + '-name')?.focus()
      return
    }
    setSending(true)
    setError('')
    try {
      await api('/tool-requests', { method: 'POST', body: { name: value } })
      setOpen(false)
      toast({ kind: 'success', message: '도구 추가를 요청했어요' })
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '요청을 보내지 못했어요. 다시 시도해 주세요')
    } finally {
      setSending(false)
    }
  }

  function close() {
    if (!sending) setOpen(false)
  }

  function startRequest() {
    setName('')
    setError('')
    setOpen(true)
  }

  return (
    <>
      <Button variant="ghost" className={styles.addButton} onClick={startRequest}>
        목록에 없는 도구 요청
      </Button>
      <Modal open={open} onClose={close} title="도구 추가 요청" actions={
        <>
          <Button variant="secondary" disabled={sending} onClick={close}>취소</Button>
          <Button type="submit" form={formId} loading={sending}>요청 보내기</Button>
        </>
      }>
        <form id={formId} onSubmit={(event) => { event.preventDefault(); void send() }}>
          <Input
            id={formId + '-name'}
            label="도구 이름"
            value={name}
            maxLength={50}
            readOnly={sending}
            aria-required
            data-autofocus
            onChange={(event) => {
              setName(event.target.value)
              setError('')
            }}
            helper="추가할 도구 이름을 50자 이내로 적어 주세요"
            error={error}
          />
        </form>
      </Modal>
    </>
  )
}
