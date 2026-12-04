const siteUrl = 'https://seomeoki-frontend.vercel.app/'
const title = '써머키 | AI 활용 레시피 커뮤니티'
const description = 'AI로 해낸 일을 레시피로 나눠요. 프롬프트를 내 상황에 맞게 바꿔 써보고, 어떤 결과가 나왔는지 함께 기록해요.'

export function HomeSearch() {
  return (
    <>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={siteUrl} />
      <script type="application/ld+json">{JSON.stringify({
        '@context': 'https://schema.org', '@type': 'WebSite', name: '써머키', alternateName: 'Seomeoki', url: siteUrl,
      })}</script>
    </>
  )
}

export function HomeIntro() {
  return (
    <header className="home-intro">
      <h1 className="text-title-2">써머키 AI 활용 레시피 커뮤니티</h1>
      <p>{description}</p>
      <nav aria-label="AI 활용 주제">
        <a href="/topics/writing">글쓰기와 문서</a>
        <a href="/topics/study">공부</a>
        <a href="/topics/automation">업무 자동화</a>
        <a href="/topics">전체 주제</a>
      </nav>
    </header>
  )
}
