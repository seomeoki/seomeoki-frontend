const attemptsHeading = '\n\n## 해 본 것\n\n'

export function joinQuestion(body: string, attempts?: string) {
  const detail = attempts?.trim()
  if (!detail) return { body }
  const problem = body.trim()
  return { body: problem + attemptsHeading + detail, questionAttemptsOffset: problem.length }
}

export function questionParts(body: string, offset?: number | null) {
  if (offset === null || offset === undefined || !Number.isInteger(offset) || offset <= 0 || !body.startsWith(attemptsHeading, offset)) {
    return { body }
  }
  return { body: body.slice(0, offset), attempts: body.slice(offset + attemptsHeading.length) }
}
