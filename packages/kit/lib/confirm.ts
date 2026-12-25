// The guard before anything destructive on a database: name the host, and have it typed back.
import { createInterface } from 'node:readline/promises'

/** Where a Postgres connection string really goes: `?host=` wins over the address, and `PGHOST` fills an empty one. */
export function hostOf(databaseUrl: string, env: Record<string, string | undefined> = process.env) {
  const url = new URL(databaseUrl)
  return url.searchParams.get('host') || url.host || env.PGHOST || 'localhost'
}

/** This machine, by name, address or socket path. */
export const isLocal = (host: string) =>
  host.startsWith('/') || /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)

/** True for a local host, and for a remote one only when the person types it exactly. */
export async function confirmHost(
  host: string,
  actions: string[],
  {
    input = process.stdin,
    output = process.stderr,
  }: { input?: NodeJS.ReadableStream; output?: NodeJS.WritableStream } = {},
) {
  if (isLocal(host)) return true
  output.write(
    `\nThis changes a REMOTE database: ${host}\n${actions.map((a) => `  · ${a}\n`).join('')}`,
  )
  const lines = createInterface({ input, output })
  try {
    return (await lines.question(`Type the host to go on ("${host}"): `)).trim() === host
  } finally {
    lines.close()
  }
}
