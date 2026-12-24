/**
 * Tells the running site to drop its cached data. Does nothing unless SITE_URL and ADMIN_INGEST_SECRET
 * are set. It never fails an import, because the site also refreshes by itself after ten minutes.
 */
export async function refreshSite() {
  const siteUrl = process.env.SITE_URL?.trim();
  const secret = process.env.ADMIN_INGEST_SECRET?.trim();
  if (!siteUrl || !secret) return;

  try {
    const response = await fetch(new URL("/api/admin/revalidate", siteUrl), {
      method: "POST",
      headers: { "x-admin-ingest-secret": secret },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    console.log("[refreshSite] The site will show the new data on the next visit.");
  } catch (error) {
    console.warn("[refreshSite] Could not refresh the site; it will pick up the new data by itself.", error);
  }
}
