import type { DeviceSession } from '#shared/types'
import type { Database } from '#shared/types/database.types'

// Signed-in devices: where the person is logged in, and ending a session elsewhere. Each call throws when it fails.
export function useSessions() {
  const supabase = useSupabaseClient<Database>()

  async function list(): Promise<DeviceSession[]> {
    const { data, error } = await supabase.rpc('my_sessions')
    if (error) throw error
    return data.map((s) => ({
      id: s.id,
      userAgent: s.user_agent,
      ip: s.ip,
      lastSeen: s.last_seen,
      current: s.current,
    }))
  }

  async function end(id: string) {
    const { error } = await supabase.rpc('end_session', { p_id: id })
    if (error) throw error
  }

  async function endOthers() {
    const { error } = await supabase.auth.signOut({ scope: 'others' })
    if (error) throw error
  }

  return { list, end, endOthers }
}
