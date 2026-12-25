import type { ApiKey } from '#shared/types'
import type { Database } from '#shared/types/database.types'

// API keys for integrations (the read-only REST API at /api/v1). Each call throws when it fails.
export function useApiKeys() {
  const supabase = useSupabaseClient<Database>()

  async function list(): Promise<ApiKey[]> {
    const { data, error } = await supabase
      .from('api_key')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) throw error
    return data.map((k) => ({
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      lastUsedAt: k.last_used_at,
      revokedAt: k.revoked_at,
    }))
  }

  /** Returns the whole key, which cannot be read again. */
  async function create(name: string): Promise<string> {
    const { data, error } = await supabase.rpc('create_api_key', { p_name: name })
    if (error) throw error
    return data
  }

  async function revoke(id: string) {
    const { error } = await supabase.rpc('revoke_api_key', { p_id: id })
    if (error) throw error
  }

  return { list, create, revoke }
}
