import type { useToast } from '../../shared/ui'
import { copyText } from '../../shared/lib/clipboard'

export const postUrl = (id: number, community = false) => `${window.location.origin}${community ? '/community' : ''}/posts/${id}`

export async function copyLink(url: string, toast: ReturnType<typeof useToast>) {
  try {
    await copyText(url)
    toast({ kind: 'success', message: '링크를 복사했어요' })
  } catch {
    toast({ kind: 'error', message: '링크를 복사하지 못했어요. 주소창의 주소를 직접 복사해 주세요' })
  }
}
