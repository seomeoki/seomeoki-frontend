import { useState } from 'react'
import { Link, useLocation, useMatch } from 'react-router'
import { peekReturnTo, type Provider } from './login'
import { useLoginAttempt } from './loginPrompt'
import kakaoLogo from './assets/kakao.svg'
import naverLogo from './assets/naver.svg'
import googleLogo from './assets/google.svg'
import kakaoLoading from './assets/kakao-loading.svg'
import naverLoading from './assets/naver-loading.svg'
import googleLoading from './assets/google-loading.svg'
import styles from './LoginPanel.module.css'

const providers = [
  { id: 'kakao', label: '카카오 로그인', logo: kakaoLogo, spinner: kakaoLoading },
  { id: 'naver', label: '네이버 로그인', logo: naverLogo, spinner: naverLoading },
  { id: 'google', label: 'Google로 로그인', logo: googleLogo, spinner: googleLoading },
] as const

// 로그인 화면과 로그인 안내 창이 함께 쓰는 단추와 동의 안내
export function LoginPanel() {
  const { pending, begin } = useLoginAttempt()
  const { pathname, search, hash } = useLocation()
  const onLoginPage = useMatch('/login')
  const [failed, setFailed] = useState(false)

  function login(provider: Provider) {
    setFailed(false)
    try {
      const returnTo = onLoginPage ? peekReturnTo() ?? '/' : `${pathname}${search}${hash}`
      begin(provider, returnTo)
    } catch {
      setFailed(true)
    }
  }

  return (
    <div className={styles.panel}>
      <div className={styles.buttons}>
        {providers.map(({ id, label, logo, spinner }) => (
          <button
            key={id}
            type="button"
            className={`${styles.socialButton} ${styles[id]} text-label-1`}
            data-autofocus={(pending === null && id === 'kakao') || undefined}
            disabled={pending !== null}
            aria-busy={pending === id || undefined}
            onClick={() => login(id)}
          >
            <img src={logo} alt="" />
            <span>{pending === id ? '로그인하는 중' : label}</span>
            {pending === id && <img className={styles.spinner} src={spinner} alt="" />}
          </button>
        ))}
      </div>
      {failed && <p role="alert">로그인을 시작하지 못했어요. 다시 시도해 주세요</p>}
      <p className={styles.note}>
        소셜 로그인을 시작하면 선택한 제공자의 회원 식별값을 받아 계정을 연결해요. 가입할 때 지금 적용되는 이용약관과 개인정보 처리방침, 위키 기여와 재사용 안내를 확인하고 만 14세 이상인지 확인해요.
      </p>
      <p className={styles.links}>
        <Link to="/guide/terms" target="_blank" rel="noopener">이용 약관 보기<span className="visually-hidden"> (새 탭)</span></Link>
        <Link to="/guide/privacy" target="_blank" rel="noopener">개인정보 처리방침 보기<span className="visually-hidden"> (새 탭)</span></Link>
      </p>
    </div>
  )
}
