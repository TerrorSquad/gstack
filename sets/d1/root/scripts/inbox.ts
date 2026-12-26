// `pnpm inbox`: what users reported, with screenshots saved to .inbox/. `--watch` prints new ones as they arrive.
// Reads only, from the local database; `--remote` reads the one on Cloudflare.
import { execFileSync } from 'node:child_process'

import { inbox, type Report } from './inboxPrint'

const where = process.argv.includes('--remote') ? '--remote' : '--local'

function query(command: string, tries = 10): Report[] {
  try {
    const out = execFileSync(
      'node_modules/.bin/wrangler',
      ['d1', 'execute', 'DB', where, '--json', '--command', command],
      { encoding: 'utf8', maxBuffer: 100_000_000 },
    )
    return JSON.parse(out)[0].results
  } catch (error) {
    // the running app writes to the same local file
    if (tries > 1 && String((error as { stdout?: string }).stdout).includes('SQLITE_BUSY'))
      return query(command, tries - 1)
    throw error
  }
}

await inbox(async (since) =>
  query(
    `select f.id, f.created_at, u.email as who, f.page, f.message, f.context, f.screenshot
     from feedback f join user u on u.id = f.owner_id
     where f.created_at > '${since.replaceAll("'", "''")}' order by f.created_at desc limit 50`,
  ).toReversed(),
)
