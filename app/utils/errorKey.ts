// What a person can do something about gets its own sentence. A route says why with `data: { reason }`; the sign-in
// libraries and the database send a code; the rest is read from the HTTP status.
const CODES: Record<string, string> = {
  same_password: 'errors.samePassword',
  weak_password: 'errors.weakPassword',
  PASSWORD_TOO_SHORT: 'errors.weakPassword',
  INVALID_PASSWORD: 'errors.wrongPassword',
  email_exists: 'errors.emailTaken',
  user_already_exists: 'errors.emailTaken',
  USER_ALREADY_EXISTS: 'errors.emailTaken',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'errors.emailTaken',
  '23505': 'errors.duplicate',
  '23514': 'errors.invalid',
  '42501': 'errors.forbidden',
  PT429: 'errors.tooMany',
}
const STATUSES: Record<number, string> = {
  401: 'errors.signedOut',
  403: 'errors.forbidden',
  413: 'errors.tooLarge',
  429: 'errors.tooMany',
}

interface Failure {
  code?: string
  status?: number
  statusCode?: number
  message?: string
  response?: { status?: number }
  data?: { data?: { reason?: string } }
}

/** The text key for what went wrong in any request or sign-in call. `fallback` is the page’s own sentence. */
export function errorKey(error: unknown, fallback = 'common.saveError'): string {
  const { code, status, statusCode, message, response, data } = (error ?? {}) as Failure
  const reason = data?.data?.reason
  if (reason) return `errors.${reason}`
  if (code && Object.hasOwn(CODES, code)) return CODES[code]!
  if (/failed to fetch|fetch failed|no response|networkerror|load failed/i.test(message ?? ''))
    return 'errors.offline'
  return STATUSES[status ?? statusCode ?? response?.status ?? 0] ?? fallback
}
