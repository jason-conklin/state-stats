import { revalidateTag, unstable_cache } from "next/cache";
import { shareRunning } from "./shareRunning";

const CACHE_SECONDS = 10 * 60;
const TAG = "imported-data";

/**
 * Caches a database query in Next's data cache, which all server instances on Vercel share. After
 * CACHE_SECONDS the next visit still gets the cached result, and the query runs again in the background.
 *
 * - The result has to survive JSON and stay under 2 MB; Next does not cache anything larger.
 * - A query that throws is not cached.
 * - unstable_cache lets every simultaneous visit read, query and store on its own. The outer shareRunning
 *   shares that work within an instance; the inner one does so for refreshes in the background.
 * - The cache outlives a deployment, so the key includes the deployment: new code never reads old shapes.
 */
export function cacheQuery<T>(name: string, query: () => Promise<T>): () => Promise<T> {
  return shareRunning(
    unstable_cache(shareRunning(query), [name, process.env.VERCEL_DEPLOYMENT_ID ?? "local"], {
      revalidate: CACHE_SECONDS,
      tags: [TAG],
    }),
  );
}

/** Makes the next visit read the database again. Call it from a route handler after data has changed. */
export function expireCachedData() {
  revalidateTag(TAG, { expire: 0 });
}
