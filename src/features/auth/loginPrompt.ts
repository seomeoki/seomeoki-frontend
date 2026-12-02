import { createContext, useContext } from 'react'

// 로그인이 필요한 동작에서 부른다. reason은 창 제목이 된다
export type RequestLogin = (reason?: string) => void

export const LoginPromptContext = createContext<RequestLogin>(() => {})

export function useLoginPrompt() {
  return useContext(LoginPromptContext)
}
