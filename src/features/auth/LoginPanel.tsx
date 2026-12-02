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
      </div>
      <p className={styles.note}>
        계속하면 이용 약관과 위키 공개 라이선스에 동의하게 돼요. 위키에 쓴 글은 탈퇴한 뒤에도 익명으로 남아요
      </p>
      <p className={styles.links}>
        <Link to="/guide/terms">이용 약관 보기</Link>
        <Link to="/guide/rules">라이선스 보기</Link>
      </p>
    </div>
  )
}
