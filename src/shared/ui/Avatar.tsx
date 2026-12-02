import styles from './Avatar.module.css'

type Props = {
  nickname: string
  src?: string | null
  size?: 24 | 32 | 40 | 64
}

// 사진이 없으면 닉네임 첫 글자를 보여 준다. 닉네임은 옆에 글자로 함께 쓰므로 장식으로 둔다
export function Avatar({ nickname, src, size = 32 }: Props) {
  return (
    <span className={`${styles.avatar} ${styles[`s${size}`]}`} aria-hidden>
      {src ? <img src={src} alt="" /> : Array.from(nickname)[0]}
    </span>
  )
}
