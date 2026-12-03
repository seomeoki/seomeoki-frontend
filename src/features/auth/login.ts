export type Provider = 'google' | 'kakao' | 'naver'

const RETURN_KEY = 'seomeoki.loginReturnTo'
const LOGIN_STARTED_KEY = 'seomeoki.loginStarted'

// 서버는 로그인 뒤 항상 첫 화면으로 보내므로 돌아갈 위치를 브라우저에 맡겨 둔다
export function startLogin(provider: Provider, returnTo: string) {
  sessionStorage.setItem(RETURN_KEY, returnTo)
  sessionStorage.setItem(LOGIN_STARTED_KEY, '1')
  window.location.assign(`/oauth2/authorization/${provider}`)
}

export function takeLoginStarted() {
  const started = sessionStorage.getItem(LOGIN_STARTED_KEY) === '1'
  sessionStorage.removeItem(LOGIN_STARTED_KEY)
  return started
}

// 같은 사이트 안의 경로만 돌려준다
function safePath(value: string | null) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : null
}

// 로그인 화면으로 보내기 전에 돌아올 위치를 적어 둔다
export function rememberReturnTo(path: string) {
  sessionStorage.setItem(RETURN_KEY, path)
}

export function peekReturnTo() {
  return safePath(sessionStorage.getItem(RETURN_KEY))
}

export function takeReturnTo() {
  const value = peekReturnTo()
  sessionStorage.removeItem(RETURN_KEY)
  return value
}
