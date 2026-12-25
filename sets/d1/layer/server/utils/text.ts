/** A text from a request: a string, trimmed, not longer than `max`, and not empty unless `optional`. */
export function text(value: unknown, name: string, max: number, optional = false): string {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if ((!trimmed && !optional) || trimmed.length > max)
    throw createError({ statusCode: 400, message: `${name}: 1 to ${max} characters` })
  return trimmed
}
