import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ToastProvider } from '../ui'
import { Markdown } from './Markdown'

describe('본문 Markdown', () => {
  it('맨 https 주소를 새 창 링크로 바꾼다', () => {
    render(<ToastProvider><Markdown>{'참고 https://example.com/docs 여기'}</Markdown></ToastProvider>)
    const link = screen.getByRole('link', { name: 'https://example.com/docs' })
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer nofollow ugc')
  })

  it('새 회원 글은 주소를 그대로 보이고 이동 전에 묻는다', async () => {
    const user = userEvent.setup()
    render(<ToastProvider><Markdown confirmLinks>{'[설명서](https://example.com/a)'}</Markdown></ToastProvider>)
    await user.click(screen.getByRole('link', { name: 'https://example.com/a' }))
    expect(screen.getByRole('heading', { name: '다른 사이트로 이동할까요?' })).toBeInTheDocument()
  })

  it('각주 링크와 복귀 링크가 서로를 가리킨다', () => {
    const { container } = render(<ToastProvider><Markdown>{'본문[^1]\n\n[^1]: 설명'}</Markdown></ToastProvider>)
    const ref = container.querySelector('sup a') as HTMLAnchorElement
    const back = container.querySelector('a[data-footnote-backref]') as HTMLAnchorElement
    expect(ref.id).not.toBe('')
    expect(back.getAttribute('href')).toBe(`#${ref.id}`)
  })
})
