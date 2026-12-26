import { timingSafeEqual } from 'node:crypto'

/** Compares a shared secret in constant time, so the answer's delay gives nothing away. Unset matches nothing. */
export function sameSecret(given: string | undefined, secret: string): boolean {
  const a = Buffer.from(given ?? '')
  const b = Buffer.from(secret)
  return b.length > 0 && a.length === b.length && timingSafeEqual(a, b)
}
