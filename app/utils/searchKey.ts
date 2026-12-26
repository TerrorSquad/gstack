/** A text as search compares it: lower case and without accents, so "coric" finds "Ćorić". */
const searchKey = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

/** Whether what was typed is in any of the texts. Nothing typed matches everything. */
export const matches = (query: string, ...texts: (string | null | undefined)[]) => {
  const wanted = searchKey(query.trim()).replaceAll('đ', 'd')
  // đ has no accent to take off, and is typed as d or as dj
  return texts.some((text) => {
    const key = searchKey(text ?? '')
    return ['d', 'dj'].some((dj) => key.replaceAll('đ', dj).includes(wanted))
  })
}
