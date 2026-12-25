import { twoFactorClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/vue'

export const authClient = createAuthClient({ plugins: [twoFactorClient()] })

/** Better Auth answers with data or an error; the stores throw, as every backend's do. */
export async function unwrap<T>(
  answer: Promise<{ data: T; error: { message?: string } | null }>,
): Promise<NonNullable<T>> {
  const { data, error } = await answer
  if (error) throw new Error(error.message || 'request failed')
  return data as NonNullable<T>
}
