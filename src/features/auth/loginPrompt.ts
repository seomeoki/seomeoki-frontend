import { createContext, useContext } from 'react'
import type { Provider } from './login'

// 로그인이 필요한 동작에서 부른다. reason은 창 제목이 된다
export type RequestLogin = (reason?: string) => void

export const LoginPromptContext = createContext<RequestLogin>(() => {})

export function useLoginPrompt() {
  return useContext(LoginPromptContext)
}

type LoginAttempt = {
  pending: Provider | null
  begin: (provider: Provider, returnTo: string) => void
}

export const LoginAttemptContext = createContext<LoginAttempt | null>(null)

export function useLoginAttempt() {
  const attempt = useContext(LoginAttemptContext)
  if (!attempt) throw new Error('로그인 패널에 LoginProvider가 필요합니다')
  return attempt
}
