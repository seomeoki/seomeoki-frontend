import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import styles from './AdSlot.module.css'
import { adsEnabled, units, type Unit } from './units'

const SCRIPT = 'https://t1.kakaocdn.net/kas/static/ba.min.js'

type AdFit = { render?: (el: Element) => void; destroy?: (el: Element) => void }
declare global {
  interface Window {
    adfit?: AdFit
    [key: `seomeokiAdFail${string}`]: (() => void) | undefined
  }
}


// 스크립트는 한 번만 넣는다. 불러온 뒤에는 처음 실행될 때 화면의 광고 자리를 스스로 찾는다
function loadScript(onError: () => void) {
  const found = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`)
  if (found) {
    found.addEventListener('error', onError)
    return false
  }
  const script = document.createElement('script')
  script.src = SCRIPT
  script.async = true
  script.charset = 'utf-8'
  script.addEventListener('error', onError)
  document.body.appendChild(script)
  return true
}

// 애드핏 배너 자리. 높이를 미리 잡아 두고 광고를 받지 못하면 접는다
export function AdSlot() {
  const box = useRef<HTMLDivElement>(null)
  const ins = useRef<HTMLModElement>(null)
  const name = `seomeokiAdFail${useId().replace(/[^a-zA-Z0-9]/g, '')}` as const
  // undefined는 아직 폭을 재기 전, null은 맞는 크기가 없음
  const [unit, setUnit] = useState<Unit | null>()
  const [failed, setFailed] = useState(false)

  // 들어갈 자리의 폭에 맞는 크기를 고른다
  useLayoutEffect(() => {
    const width = box.current?.clientWidth ?? 0
    setUnit(units().find((u) => u.width <= width) ?? null)
  }, [])

  useEffect(() => {
    const el = ins.current
    if (!unit || !el) return
    window[name] = () => setFailed(true)
    const added = loadScript(() => setFailed(true))
    if (!added) window.adfit?.render?.(el)
    return () => {
      window.adfit?.destroy?.(el)
      delete window[name]
    }
  }, [unit, name])

  if (!adsEnabled() || failed || unit === null) return null
  return (
    <div ref={box} className={styles.slot} aria-label="광고" role="complementary">
      {unit && (
        <>
          <span className={styles.label} aria-hidden>광고</span>
          <div className={styles.area} style={{ minHeight: unit.height }}>
            <ins
              ref={ins}
              className="kakao_ad_area"
              style={{ display: 'none', width: '100%' }}
              data-ad-unit={unit.id}
              data-ad-width={unit.width}
              data-ad-height={unit.height}
              data-ad-onfail={name}
            />
          </div>
        </>
      )}
    </div>
  )
}
