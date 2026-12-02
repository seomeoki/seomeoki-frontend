import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkImage, uploadImage } from './upload'

afterEach(() => vi.unstubAllGlobals())

const image = (type: string, size: number) => new File([new Uint8Array(size)], 'a', { type })

describe('이미지 올리기', () => {
  it('형식과 크기를 먼저 확인한다', () => {
    expect(checkImage(image('image/png', 10))).toBeNull()
    expect(checkImage(image('application/pdf', 10))).toContain('이미지가 아니에요')
    expect(checkImage(image('image/jpeg', 8.2 * 1024 * 1024))).toBe('고른 파일이 8.2MB예요. 5MB보다 작은 JPG나 PNG로 다시 골라 주세요')
  })

  it('서명된 주소에 받은 방법과 헤더로 올리고 이미지 주소를 돌려준다', async () => {
    const fetch = vi.fn(async (url: string) =>
      url === '/api/v1/files/presign'
        ? Response.json({ uploadUrl: 'https://store/x', method: 'PUT', headers: { 'Content-Type': 'image/png' }, fileUrl: 'https://cdn/x.png' })
        : new Response(null, { status: 200 }),
    )
    vi.stubGlobal('fetch', fetch)
    await expect(uploadImage(image('image/png', 10))).resolves.toBe('https://cdn/x.png')
    expect(fetch.mock.calls[1]).toMatchObject(['https://store/x', { method: 'PUT', headers: { 'Content-Type': 'image/png' } }])
  })

  it('저장소가 거절하면 실패로 알린다', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url === '/api/v1/files/presign' ? Response.json({ uploadUrl: 'https://store/x', method: 'PUT', headers: {}, fileUrl: 'f' }) : new Response(null, { status: 403 })))
    await expect(uploadImage(image('image/png', 10))).rejects.toMatchObject({ code: 'UPLOAD_FAILED' })
  })
})
