// 백엔드 설계 6.1 공통 규칙

// 커서 목록. 다음 쪽이 없으면 nextCursor가 null이다
export type CursorPage<T> = {
  items: T[]
  nextCursor: string | null
}

export type FieldError = {
  field: string
  message: string
}

// 오류 응답 본문
export type ErrorBody = {
  code: string
  message: string
  fieldErrors?: FieldError[]
}
