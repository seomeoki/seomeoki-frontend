import styles from './PagePlaceholder.module.css'

type Props = {
  title: string
  description: string
}

// 화면 작업 전의 자리 표시. 각 화면을 만들면서 지운다
export function PagePlaceholder({ title, description }: Props) {
  return (
    <section className={styles.placeholder}>
      <title>{`${title} | 써머키`}</title>
      <h1 className="text-title-2">{title}</h1>
      <p className={styles.description}>{description}</p>
      <p className={styles.note}>아직 준비 중인 화면이에요.</p>
    </section>
  )
}
