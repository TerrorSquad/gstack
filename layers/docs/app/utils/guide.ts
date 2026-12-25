export interface GuidePage {
  slug: string
  title: string
  body: string
}

/** The help pages in one language, from `…/<lang>/<slug>.md` files: `index` first, the rest by file name. */
export function guidePages(files: Record<string, string>, lang: string): GuidePage[] {
  const bodies = new Map<string, string>()
  // English first, so the reader's language overwrites it where there is a translation
  for (const wanted of ['en', lang])
    for (const [path, body] of Object.entries(files)) {
      const [dir, file] = path.split('/').slice(-2) as [string, string]
      if (dir === wanted) bodies.set(file.replace(/\.md$/, ''), body)
    }
  const order = (slug: string) => (slug === 'index' ? '' : slug)
  return [...bodies]
    .toSorted(([a], [b]) => order(a).localeCompare(order(b)))
    .map(([slug, body]) => ({ slug, title: /^# (.+)$/m.exec(body)?.[1] ?? slug, body }))
}
