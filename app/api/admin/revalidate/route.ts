import { NextResponse } from "next/server";
import { rejectUnlessAdmin } from "@/lib/adminAuth";
import { expireCachedData } from "@/lib/dataCache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Called by the ingestion scripts, which run outside the site and cannot reach its cache directly. */
export async function POST(request: Request) {
  const rejection = rejectUnlessAdmin(request);
  if (rejection) return rejection;

  expireCachedData();
  return NextResponse.json({ ok: true });
}
