import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../ui'
import { Markdown } from './Markdown'

describe('본문 Markdown', () => {
  it('회원 멘션만 연결하고 코드와 기존 링크는 보존한다', () => {
    const body = '**@가나다** @없는이름 @abcdefghijklmnopqrstu `@가나다` [@가나다](/wiki/원문)'
    render(<ToastProvider><Markdown mentionedNicknames={['가나다', 'abcdefghijklmnopqrst']}>{body}</Markdown></ToastProvider>)
    const links = screen.getAllByRole('link', { name: '@가나다' })
    expect(links).toHaveLength(2)
    expect(links[0]).toHaveAttribute('href', '/users/' + encodeURIComponent('가나다'))
    expect(links[1].getAttribute('href')).toContain('/wiki/')
    expect(screen.queryByRole('link', { name: '@없는이름' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '@abcdefghijklmnopqrst' })).not.toBeInTheDocument()
  })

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

  it('같은 출처의 절대 주소와 상대 주소는 링크 이름을 그대로 두고 바로 이동한다', () => {
    const inside = window.location.origin + '/wiki/a'
    render(<ToastProvider><Markdown confirmLinks>{`[문서](${inside}) [주제](/topics/development)`}</Markdown></ToastProvider>)
    expect(screen.getByRole('link', { name: '문서' })).toHaveAttribute('href', inside)
    expect(screen.getByRole('link', { name: '문서' })).not.toHaveAttribute('target')
    expect(screen.getByRole('link', { name: '주제' })).toHaveAttribute('href', '/topics/development')
  })

  it('다른 호스트의 주소를 확인한 뒤에만 새 창을 연다', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    try {
      const url = new URL('//outside.example/path', window.location.origin).href
      render(<ToastProvider><Markdown confirmLinks>{'[관련 문서](//outside.example/path)'}</Markdown></ToastProvider>)
      const link = screen.getByRole('link', { name: url })
      await userEvent.click(link)
      await userEvent.click(screen.getByRole('button', { name: '취소' }))
      expect(open).not.toHaveBeenCalled()
      link.focus()
      await userEvent.keyboard('{Enter}')
      await userEvent.click(screen.getByRole('button', { name: '이동하기' }))
      expect(open).toHaveBeenCalledWith(url, '_blank', 'noopener,noreferrer')
    } finally {
      open.mockRestore()
    }
  })
})
