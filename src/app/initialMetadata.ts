const initialPath = window.location.pathname
const initialTags = Array.from(document.head.querySelectorAll(
  'title, meta[name="description"], meta[name="robots"], link[rel="canonical"], script[type="application/ld+json"], meta[property^="og:"], meta[name^="twitter:"]',
))

// 첫 응답의 메타 정보는 해당 주소에만 적용한다
export function syncInitialMetadata(pathname: string) {
  for (const tag of initialTags) {
    const shareTag = tag.matches('meta[property^="og:"], meta[name^="twitter:"]')
    const keep = pathname === initialPath && (pathname !== '/' || shareTag)
    if (!keep) tag.remove()
    else if (!tag.isConnected) document.head.append(tag)
  }
}
