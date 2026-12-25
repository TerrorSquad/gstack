/** Every row of a query. The data API answers at most `max_rows` rows (supabase/config.toml, 1000) and says nothing
 *  about the rest, so a list or an export that grows past it is cut short without an error. */
export async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  size = 1000,
): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    // one page after another: only a full one says there may be more
    // oxlint-disable-next-line no-await-in-loop
    const { data, error } = await page(rows.length, rows.length + size - 1)
    if (error) throw error
    rows.push(...(data ?? []))
    if ((data?.length ?? 0) < size) return rows
  }
}
