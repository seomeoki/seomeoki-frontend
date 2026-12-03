import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { startLogin, type Provider } from './login'
import { LoginAttemptContext, LoginPromptContext, type RequestLogin } from './loginPrompt'

type Props = {
  requestLogin: RequestLogin
  children: ReactNode
}

export function LoginProvider({ requestLogin, children }: Props) {
  const [pending, setPending] = useState<Provider | null>(null)
  const inFlight = useRef(false)
  const reset = useCallback(() => {
    inFlight.current = false
    setPending(null)
  }, [])

  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (event.persisted) reset()
    }
    window.addEventListener('pageshow', restore)
    window.navigation?.addEventListener('navigateerror', reset)
    return () => {
      window.removeEventListener('pageshow', restore)
      window.navigation?.removeEventListener('navigateerror', reset)
    }
  }, [reset])

  function begin(provider: Provider, returnTo: string) {
    if (inFlight.current) return
    inFlight.current = true
    setPending(provider)
    try {
      startLogin(provider, returnTo)
    } catch (error) {
      reset()
      throw error
    }
  }

  return (
    <LoginPromptContext value={requestLogin}>
      <LoginAttemptContext value={{ pending, begin }}>{children}</LoginAttemptContext>
    </LoginPromptContext>
  )
}
