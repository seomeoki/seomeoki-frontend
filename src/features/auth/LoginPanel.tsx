import { Link } from 'react-router'
import { Button } from '../../shared/ui'
import { startLogin } from './login'
import styles from './LoginPanel.module.css'

type Props = {
  returnTo: string
}

// 로그인 화면과 로그인 안내 창이 함께 쓰는 단추와 동의 안내
export function LoginPanel({ returnTo }: Props) {
  return (
    <div className={styles.panel}>
      <div className={styles.buttons}>
        <Button variant="secondary" onClick={() => startLogin('google', returnTo)} data-autofocus>구글로 계속하기</Button>
        <Button variant="secondary" onClick={() => startLogin('kakao', returnTo)}>카카오로 계속하기</Button>
        <Button variant="secondary" onClick={() => startLogin('naver', returnTo)}>네이버로 계속하기</Button>
      </div>
      <p className={styles.note}>
        처음이면 가입할 때 이용 약관, 개인정보 처리방침, 위키 공개 라이선스에 동의를 받아요
      </p>
      <p className={styles.links}>
        <Link to="/guide/terms">이용 약관 보기</Link>
        <Link to="/guide/privacy">개인정보 처리방침 보기</Link>
      </p>
    </div>
  )
}
