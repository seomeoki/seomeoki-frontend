import type { ClipboardEvent } from 'react'

// 클립보드 API가 막힌 환경에서는 선택해 복사하는 방식으로 한 번 더 시도한다
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    if (!ok) throw new Error('copy failed')
  }
}

// 이미지 파일이 있을 때만 브라우저의 기본 붙여넣기를 대신한다
export function pasteImages(event: ClipboardEvent<HTMLElement>, attach: (files: File[]) => void) {
  if (event.defaultPrevented) return
  if (event.target instanceof Element && event.target.closest('dialog') !== event.currentTarget.closest('dialog')) return
  const data = event.clipboardData
  let images = Array.from(data.files).filter((file) => file.type.startsWith('image/'))
  if (!images.length) {
    images = Array.from(data.items).filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile()).filter((file): file is File => file !== null)
  }
  if (!images.length) return
  event.preventDefault()
  attach(images)
}
