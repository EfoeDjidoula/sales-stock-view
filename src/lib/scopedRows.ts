/** Read all pages through the caller's scoped query; a failed page never becomes an empty result. */
export async function readAllScopedRows<T = Record<string, unknown>>(query: () => any): Promise<T[]> {
  const rows: T[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await query().range(offset, offset + size - 1);
    if (error) throw new Error(error.message);
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < size) return rows;
  }
}
