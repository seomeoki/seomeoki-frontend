import { useRef, useState } from 'react'
import { ApiError, checkImage, uploadImage } from '../../../shared/api'
import { LIMITS } from './form'

type Upload = { key: string; name: string; size: number; url?: string; error?: string; file?: File }

// 이미지는 고르는 즉시 올리고 실패한 것은 다시 올리거나 뺄 수 있다
export function usePostImages(urls: string[], onChange: (urls: string[]) => void) {
  const [pending, setPending] = useState<Upload[]>([])
  const [limitMessage, setLimitMessage] = useState('')
  const latest = useRef(urls)
  latest.current = urls

  async function upload(item: Upload) {
    setPending((list) => list.map((p) => (p.key === item.key ? { ...p, error: undefined } : p)))
    try {
      const url = await uploadImage(item.file!)
      latest.current = [...latest.current, url]
      onChange(latest.current)
      setPending((list) => list.filter((p) => p.key !== item.key))
    } catch (e) {
      setPending((list) => list.map((p) => (p.key === item.key ? { ...p, error: e instanceof ApiError ? e.message : '이미지를 올리지 못했어요' } : p)))
    }
  }

  function choose(files: File[]) {
    if (!files.length) return
    const room = LIMITS.images - urls.length - pending.length
    setLimitMessage(files.length > room ? `이미지는 ${LIMITS.images}장까지 첨부할 수 있어요` : '')
    const picked = files.slice(0, Math.max(0, room))
    const items = picked.map((file) => ({ key: crypto.randomUUID(), name: file.name, size: file.size, file, error: checkImage(file) ?? undefined }))
    setPending((list) => [...list, ...items])
    items.filter((i) => !i.error).forEach(upload)
  }

  function remove(key: string) {
    setPending((list) => list.filter((item) => item.key !== key))
    setLimitMessage('')
  }

  function removeUrl(url: string) {
    onChange(urls.filter((item) => item !== url))
    setLimitMessage('')
  }

  return { urls, pending, choose, upload, remove, removeUrl, limitMessage, uploading: pending.some((item) => !item.error) }
}
