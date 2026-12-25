// @nuxtjs/supabase takes the first of several names that is set, so a name left over from an integration or a rename
// is still configuration: the app can talk to a dead or wrong project with every expected variable "set".
const CHAINS = [
  ['NUXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL'],
  [
    'NUXT_PUBLIC_SUPABASE_KEY',
    'SUPABASE_KEY',
    'SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_ANON_KEY',
    'NUXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'NUXT_PUBLIC_SUPABASE_ANON_KEY',
  ],
  ['NUXT_SUPABASE_SECRET_KEY', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
]

export function shadowed(env: Record<string, string | undefined>): string[] {
  return CHAINS.flatMap((chain) => {
    const [first, ...rest] = chain.filter((name) => env[name]?.trim())
    return rest
      .filter((name) => env[name] !== env[first!])
      .map((name) => `${first} wins: ${name} is set to something else and ignored`)
  })
}
