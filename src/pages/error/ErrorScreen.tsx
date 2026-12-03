import type { ReactNode } from 'react'
import { Ban, Bell, CloudOff, Hourglass, Lock, ServerCrash, TriangleAlert, Wrench } from 'lucide-react'
import { Link } from 'react-router'
import { useSession } from '../../features/auth'
import { Button, buttonClass } from '../../shared/ui'
import styles from './ErrorScreen.module.css'

import type { ErrorKind } from './errorKind'

const copy: Record<ErrorKind, { icon: ReactNode; title: string; text: string; retry: boolean }> = {
  forbidden: { icon: <Lock aria-hidden />, title: '볼 수 없는 화면이에요', text: '이 화면을 볼 권한이 없어요. 로그인한 계정을 확인해 주세요.', retry: false },
  restricted: { icon: <Ban aria-hidden />, title: '계정이 제한됐어요', text: '운영 정책에 따라 지금은 읽기만 할 수 있어요. 제한 사유는 알림에서 볼 수 있어요.', retry: false },
  server: { icon: <ServerCrash aria-hidden />, title: '잠시 문제가 생겼어요', text: '서버에서 요청을 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.', retry: true },
  network: { icon: <CloudOff aria-hidden />, title: '인터넷 연결이 끊겼어요', text: '연결을 확인한 뒤 다시 시도해 주세요.', retry: true },
  maintenance: { icon: <Wrench aria-hidden />, title: '서비스가 잠시 응답하지 않아요', text: '지금은 서비스에 연결할 수 없어요. 조금 뒤 다시 들어와 주세요.', retry: true },
  rateLimited: { icon: <Hourglass aria-hidden />, title: '잠시 쉬었다가 다시 해 주세요', text: '짧은 시간에 요청이 많았어요. 잠시 뒤 다시 시도해 주세요.', retry: true },
  unexpected: { icon: <TriangleAlert aria-hidden />, title: '화면을 불러오지 못했어요', text: '잠시 뒤 다시 불러와 주세요.', retry: true },
}

type Props = { kind: ErrorKind; onRetry?: () => void; title?: string }

// 주소가 없는 오류 화면. 무슨 일인지와 홈으로 가는 길, 다시 할 수 있으면 다시 시도를 둔다
export function ErrorScreen(props: Props) {
  return props.kind === 'forbidden' ? <Forbidden {...props} /> : <Screen {...props} />
}

// 서버는 제한 계정의 쓰기도 같은 403으로 막으므로 내 계정 상태로 구분한다
function Forbidden(props: Props) {
  const { data: me } = useSession()
  return <Screen {...props} kind={me?.status === 'RESTRICTED' ? 'restricted' : 'forbidden'} />
}

function Screen({ kind, onRetry, title }: Props) {
  const c = copy[kind]
  return (
    <section className={styles.page} role="alert">
      <title>{`${title ?? c.title} | 써머키`}</title>
      <span className={styles.icon}>{c.icon}</span>
      <h1 className="text-title-2">{title ?? c.title}</h1>
      <p className={styles.description}>{c.text}</p>
      <div className={styles.actions}>
        {c.retry && <Button onClick={onRetry ?? (() => window.location.reload())}>{kind === 'unexpected' ? '다시 불러오기' : '다시 시도'}</Button>}
        {kind === 'restricted' && <Link to="/notifications" className={buttonClass('primary')}><Bell aria-hidden size={18} />알림 보기</Link>}
        <Link to="/" className={buttonClass('secondary')} reloadDocument={kind === 'unexpected'}>홈으로 가기</Link>
      </div>
    </section>
  )
}
