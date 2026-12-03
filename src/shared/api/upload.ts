import { ApiError, api } from './client'

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

type Presign = { uploadUrl: string; method: string; headers: Record<string, string>; fileUrl: string }

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)}MB`

// 올리기 전에 형식과 크기를 먼저 확인한다. 최종 판단은 서버가 한다
export function checkImage(file: File) {
  if (!IMAGE_TYPES.includes(file.type)) return '고른 파일이 이미지가 아니에요. JPG, PNG, WebP, GIF를 골라 주세요'
  if (file.size > MAX_IMAGE_BYTES) return `고른 파일이 ${mb(file.size)}예요. 5MB보다 작은 JPG나 PNG로 다시 골라 주세요`
  return null
}

// 서버에서 서명된 주소를 받아 브라우저가 저장소로 바로 올린다. 올린 이미지 주소를 돌려준다
export async function uploadImage(file: File) {
  const problem = checkImage(file)
  if (problem) throw new ApiError(400, { code: 'INVALID_IMAGE', message: problem })
  const presign = await api<Presign>('/files/presign', { method: 'POST', body: { contentType: file.type, size: file.size } })
  let response: Response
  try {
    response = await fetch(presign.uploadUrl, { method: presign.method, headers: presign.headers, body: file })
  } catch {
    throw new ApiError(0, { code: 'NETWORK_ERROR', message: '인터넷 연결을 확인해 주세요' })
  }
  if (!response.ok) throw new ApiError(response.status, { code: 'UPLOAD_FAILED', message: '이미지를 올리지 못했어요. 잠시 뒤 다시 시도해 주세요' }, response.headers.get('Retry-After'))
  return presign.fileUrl
}
