type QueryResult<T> = { data: T | null; error: { code?: string; message: string } | null };

/**
 * Runs a Supabase read, and once more if it fails. A read that timed out on a
 * cold cache usually succeeds straight away on the second try. The caller must
 * still handle `error`: treating a failed read as "no rows" is how the map once
 * drew every district as having no hazard.
 *
 * `query` must pass its signal to `.abortSignal()`. React reuses the response of
 * an identical fetch within one server render, so without a signal the retry
 * would get the first failure back without reaching the database.
 */
export async function retryOnce<T>(
  label: string,
  query: (signal: AbortSignal) => PromiseLike<QueryResult<T>>,
): Promise<QueryResult<T>> {
  const first = await query(new AbortController().signal);
  if (!first.error) return first;
  console.error(`${label}: query failed, retrying once`, first.error.code, first.error.message);
  const second = await query(new AbortController().signal);
  if (second.error) console.error(`${label}: retry failed`, second.error.code, second.error.message);
  return second;
}
