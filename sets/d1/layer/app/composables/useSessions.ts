import type { DeviceSession } from '#shared/types'

// Signed-in devices: where the person is logged in, and ending a session elsewhere. Each call throws when it fails.
export function useSessions() {
  const list = () => $fetch<DeviceSession[]>('/api/sessions')

  async function end(id: string) {
    await $fetch(`/api/sessions/${id}`, { method: 'DELETE' })
  }

  async function endOthers() {
    await unwrap(authClient.revokeOtherSessions())
  }

  return { list, end, endOthers }
}
