import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { startLogin, type Provider } from './login'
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

type Props = {
  returnTo: string
}

// 로그인 화면과 로그인 안내 창이 함께 쓰는 단추와 동의 안내
export function LoginPanel({ returnTo }: Props) {
  const [pending, setPending] = useState<Provider | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const reset = () => setPending(null)
    function restore(event: PageTransitionEvent) {
      if (event.persisted) reset()
    }
    window.addEventListener('pageshow', restore)
    window.navigation?.addEventListener('navigateerror', reset)
    return () => {
      window.removeEventListener('pageshow', restore)
      window.navigation?.removeEventListener('navigateerror', reset)
    }
  }, [])

  function login(provider: Provider) {
    setFailed(false)
    setPending(provider)
    try {
      startLogin(provider, returnTo)
    } catch {
      setPending(null)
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
            data-autofocus={id === 'kakao' || undefined}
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
        처음이면 가입할 때 이용 약관, 개인정보 처리방침, 위키 공개 라이선스에 동의를 받아요
      </p>
      <p className={styles.links}>
        <Link to="/guide/terms">이용 약관 보기</Link>
        <Link to="/guide/privacy">개인정보 처리방침 보기</Link>
      </p>
    </div>
  )
}
