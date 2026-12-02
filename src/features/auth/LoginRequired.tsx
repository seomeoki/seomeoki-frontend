import { LogIn } from 'lucide-react'
import { Button } from '../../shared/ui'
import { useLoginPrompt } from './loginPrompt'
import styles from './LoginRequired.module.css'

type Props = {
  title: string
  description: string
}

// 로그인이 필요한 화면에 방문자가 들어왔을 때 본문 자리에 보여 준다
export function LoginRequired({ title, description }: Props) {
  const requestLogin = useLoginPrompt()
  return (
    <div className={styles.box}>
      <LogIn aria-hidden className={styles.icon} />
      <p className="text-headline">{title}</p>
      <p className={styles.description}>{description}</p>
      <Button onClick={() => requestLogin()}>로그인하기</Button>
    </div>
  )
}
