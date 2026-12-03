import { LoaderCircle } from 'lucide-react'
import { LoginRequired, useMe } from '../../features/auth'
import { WikiForm } from '../../features/wiki/WikiForm'

export default function WikiNewPage() {
  const { data: me, isPending } = useMe()
  if (isPending) return <p role="status"><LoaderCircle aria-hidden size={16} /> 불러오는 중이에요</p>
  if (!me?.nickname) return <LoginRequired title="로그인한 뒤에 위키 문서를 쓸 수 있어요" description="커뮤니티에서 확인된 내용을 문서로 모아 두는 곳이에요" />
  return <WikiForm key={me.id} me={me} initial={{ title: '', kind: null, body: '', summary: '' }} />
}
