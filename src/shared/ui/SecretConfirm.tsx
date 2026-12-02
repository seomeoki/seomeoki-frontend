import type { FieldError } from '../api'
import { ConfirmModal } from './Modal'

type Props = {
  // 서버가 SECRET_DETECTED와 함께 준 입력칸별 위치. 없으면 닫힌다
  findings: FieldError[] | null
  fieldLabel?: (field: string) => string
  onConfirm: () => void
  onCancel: () => void
}

// 인증 키로 보이는 값이 있을 때 그대로 올릴지 묻는다
export function SecretConfirm({ findings, fieldLabel = () => '', onConfirm, onCancel }: Props) {
  return (
    <ConfirmModal
      open={findings !== null}
      kind="destructive"
      title="인증 키로 보이는 값이 있어요"
      body={
        <>
          API 키나 비밀번호가 올라가면 다른 사람이 쓸 수 있어요. 지우고 다시 올리는 것을 권해요.
          {findings?.map((f, i) => (
            <span key={i} style={{ display: 'block', marginTop: 4 }}>{[fieldLabel(f.field), f.message].filter(Boolean).join(' ')}</span>
          ))}
        </>
      }
      cancelLabel="고치기"
      confirmLabel="그대로 올리기"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
