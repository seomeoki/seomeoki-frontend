import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmModal, Input, Textarea, ToastProvider, useToast } from '.'

function ModalHarness({ onConfirm }: { onConfirm: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>삭제</button>
      <ConfirmModal open={open} kind="destructive" title="글을 삭제할까요" body="되돌릴 수 없어요" confirmLabel="삭제하기" onCancel={() => setOpen(false)} onConfirm={onConfirm} />
    </>
  )
}

describe('ConfirmModal', () => {
  it('열리면 취소에 포커스를 두고 Esc로 닫히면 연 단추로 돌아간다', async () => {
    const user = userEvent.setup()
    render(<ModalHarness onConfirm={vi.fn()} />)
    const opener = screen.getByRole('button', { name: '삭제' })
    await user.click(opener)

    const dialog = screen.getByRole('dialog', { name: '글을 삭제할까요' })
    expect(screen.getByRole('button', { name: '취소' })).toHaveFocus()

    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(screen.queryByRole('button', { name: '삭제하기' })).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('확인 단추를 누르면 onConfirm을 부른다', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(<ModalHarness onConfirm={onConfirm} />)
    await user.click(screen.getByRole('button', { name: '삭제' }))
    await user.click(screen.getByRole('button', { name: '삭제하기' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })
})

describe('입력칸', () => {
  it('오류를 입력칸과 연결한다', () => {
    render(<Input label="닉네임" error="2자 이상 적어 주세요" />)
    const input = screen.getByLabelText('닉네임')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('2자 이상 적어 주세요')
  })

  it('여러 줄 입력창은 글자 수를 센다', async () => {
    const user = userEvent.setup()
    render(<Textarea label="한마디" maxLength={500} showCounter />)
    await user.type(screen.getByLabelText('한마디'), '좋아요')
    expect(screen.getByText('3/500')).toBeInTheDocument()
  })
})

describe('Toast', () => {
  it('알림 문구를 화면 낭독기 영역에 보여 준다', async () => {
    const user = userEvent.setup()
    function Trigger() {
      const toast = useToast()
      return <button type="button" onClick={() => toast({ message: '프롬프트를 복사했어요' })}>복사</button>
    }
    render(<ToastProvider><Trigger /></ToastProvider>)
    await user.click(screen.getByRole('button', { name: '복사' }))
    expect(screen.getByRole('status')).toHaveTextContent('프롬프트를 복사했어요')
  })
})
