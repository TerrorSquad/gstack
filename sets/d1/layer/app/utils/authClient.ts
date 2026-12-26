import { twoFactorClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/vue'

export const authClient = createAuthClient({ plugins: [twoFactorClient()] })

/** Better Auth answers with data or an error; the stores throw, as every backend's do. */
export async function unwrap<T>(
  answer: Promise<{ data: T; error: { message?: string; code?: string; status?: number } | null }>,
): Promise<NonNullable<T>> {
  const { data, error } = await answer
  // the code and status say which sentence the person gets (errorKey)
  if (error)
    throw Object.assign(new Error(error.message || 'request failed'), {
      code: error.code,
      status: error.status,
    })
  return data as NonNullable<T>
}
