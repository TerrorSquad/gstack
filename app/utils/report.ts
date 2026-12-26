// What a bug report carries besides its words: the last errors the page threw and where it was seen. Sign-in links
// carry tokens in their address, so an address in an error loses its query and fragment.
const errors: string[] = []

export function noteError(error: unknown) {
  const text = error instanceof Error ? error.message : String(error)
  errors.push(text.replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, '$1').slice(0, 300))
  if (errors.length > 5) errors.shift()
}

export const recentErrors = () => [...errors]

/** One line per fact, cut to what the column takes (2,000 characters). */
export const reportContext = (facts: Record<string, string>) =>
  [...Object.entries(facts).map(([k, v]) => `${k}: ${v}`), ...errors.map((e) => `error: ${e}`)]
    .join('\n')
    .slice(0, 2000)
