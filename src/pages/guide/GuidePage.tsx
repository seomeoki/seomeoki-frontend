import { useParams } from 'react-router'
import { PagePlaceholder } from '../PagePlaceholder'
import NotFoundPage from '../not-found/NotFoundPage'

const documents: Record<string, string> = {
  rules: '이용 규칙',
  terms: '약관',
  privacy: '개인정보 처리방침',
  license: '위키 공개 라이선스',
}

export default function GuidePage() {
  const { doc = '' } = useParams()
  const title = documents[doc]
  if (!title) return <NotFoundPage />
  return <PagePlaceholder title={title} description="긴 글 읽기 화면" />
}
