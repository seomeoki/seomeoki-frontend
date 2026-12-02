import { Button, buttonClass, Modal } from '../../shared/ui'

type Props = {
  open: boolean
  onClose: () => void
}

// 소셜 로그인 시작 주소로 이동한다. 로그인 뒤 돌아오기와 약관 동의는 로그인 작업에서 붙인다
export function LoginModal({ open, onClose }: Props) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="로그인"
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>닫기</Button>
          <a className={buttonClass('secondary')} href="/oauth2/authorization/google" data-autofocus>구글로 로그인</a>
          <a className={buttonClass('secondary')} href="/oauth2/authorization/kakao">카카오로 로그인</a>
        </>
      }
    >
      <p>구글이나 카카오 계정으로 바로 시작할 수 있어요. 글과 위키는 로그인 없이도 읽을 수 있어요.</p>
    </Modal>
  )
}
