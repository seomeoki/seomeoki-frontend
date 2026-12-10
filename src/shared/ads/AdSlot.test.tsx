import { act, render, screen } from '@testing-library/react'
import type { UseInfiniteQueryResult, InfiniteData } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CursorPage } from '../api'
import { InfiniteList } from '../ui'
import { AdSlot } from './AdSlot'

const scripts = () => document.querySelectorAll('script[src*="kakaocdn.net/kas/static/ba.min.js"]')
let width = 800

beforeEach(() => {
  width = 800
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  scripts().forEach((s) => s.remove())
})

describe('광고 자리', () => {
  it('광고 단위 ID가 없으면 자리도 스크립트도 만들지 않는다', () => {
    vi.stubEnv('VITE_ADFIT_UNIT_DESKTOP', '')
    vi.stubEnv('VITE_ADFIT_UNIT_MOBILE', '')
    const { container } = render(<AdSlot />)
    expect(container).toBeEmptyDOMElement()
    expect(scripts()).toHaveLength(0)
  })

  it('넓은 자리에는 728x90을 높이를 잡아 두고 스크립트는 한 번만 부른다', () => {
    vi.stubEnv('VITE_ADFIT_UNIT_DESKTOP', 'DAN-desk')
    vi.stubEnv('VITE_ADFIT_UNIT_MOBILE', 'DAN-mobile')
    const { container } = render(<><AdSlot /><AdSlot /></>)
    const ins = container.querySelectorAll('ins.kakao_ad_area')
    expect(ins).toHaveLength(2)
    expect(ins[0]).toHaveAttribute('data-ad-unit', 'DAN-desk')
    expect(ins[0]).toHaveAttribute('data-ad-width', '728')
    expect((ins[0].parentElement as HTMLElement).style.minHeight).toBe('90px')
    expect(screen.getAllByText('광고')).toHaveLength(2)
    expect(scripts()).toHaveLength(1)
  })

  it('좁은 자리에는 320x100을 쓰고 맞는 크기가 없으면 그리지 않는다', () => {
    vi.stubEnv('VITE_ADFIT_UNIT_DESKTOP', 'DAN-desk')
    vi.stubEnv('VITE_ADFIT_UNIT_MOBILE', 'DAN-mobile')
    width = 360
    const { container, unmount } = render(<AdSlot />)
    expect(container.querySelector('ins')).toHaveAttribute('data-ad-unit', 'DAN-mobile')
    unmount()
    width = 300
    expect(render(<AdSlot />).container).toBeEmptyDOMElement()
  })

  it('광고를 받지 못하면 자리를 접는다', () => {
    vi.stubEnv('VITE_ADFIT_UNIT_MOBILE', 'DAN-mobile')
    const { container } = render(<AdSlot />)
    const name = container.querySelector('ins')!.getAttribute('data-ad-onfail')!
    act(() => (window as unknown as Record<string, () => void>)[name]())
    expect(container).toBeEmptyDOMElement()
  })
})

describe('목록 중간 광고', () => {
  const query = (n: number) => ({
    data: { pages: [{ items: Array.from({ length: n }, (_, i) => i + 1), nextCursor: null, hasNext: false }], pageParams: [] },
    isPending: false,
    isError: false,
    hasNextPage: false,
  }) as unknown as UseInfiniteQueryResult<InfiniteData<CursorPage<number>>>

  it('10번째 항목 뒤에 한 번만 넣고 항목이 모자라면 넣지 않는다', () => {
    const props = { renderItem: (n: number) => <li key={n}>항목 {n}</li>, empty: null, insert: { after: 10, node: <p>끼운 자리</p> } }
    const { container, unmount } = render(<InfiniteList query={query(12)} {...props} />)
    const texts = [...container.querySelectorAll('li')].map((li) => li.textContent)
    expect(texts.indexOf('끼운 자리')).toBe(10)
    expect(texts.filter((t) => t === '끼운 자리')).toHaveLength(1)
    unmount()
    render(<InfiniteList query={query(9)} {...props} />)
    expect(screen.queryByText('끼운 자리')).not.toBeInTheDocument()
  })
})
