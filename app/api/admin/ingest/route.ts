import { NextResponse } from "next/server";
import { rejectUnlessAdmin } from "@/lib/adminAuth";
import { expireCachedData } from "@/lib/dataCache";
import { runAllMetricIngestions } from "@/scripts/ingestion/runAllMetrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rejection = rejectUnlessAdmin(request);
  if (rejection) return rejection;

  try {
    const summaries = await runAllMetricIngestions();
    return NextResponse.json({ ok: true, summaries });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown ingestion error";
    console.error("Admin ingestion failed", error);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  } finally {
    // Also after a failure: the metrics before the failed one have been written.
    expireCachedData();
  }
}
