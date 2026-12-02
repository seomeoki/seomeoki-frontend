import { useState } from 'react'

const KEY = 'seomeoki.recentSearches'
const MAX = 10

function read(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []
  } catch {
    return []
  }
}

// 최근 검색어는 이 브라우저에만 남긴다
export function useRecentSearches() {
  const [items, setItems] = useState(read)
  const save = (next: string[]) => {
    setItems(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // 저장소를 못 쓰면 이번 화면에서만 기억한다
    }
  }
  return {
    items,
    add: (query: string) => save([query, ...read().filter((item) => item !== query)].slice(0, MAX)),
    remove: (query: string) => save(items.filter((item) => item !== query)),
    clear: () => save([]),
  }
}
