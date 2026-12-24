import { NextResponse } from "next/server";

function extractProvidedSecret(request: Request) {
  const headerSecret = request.headers.get("x-admin-ingest-secret")?.trim();
  if (headerSecret) return headerSecret;

  const authHeader = request.headers.get("authorization")?.trim();
  if (!authHeader) return null;

  const lower = authHeader.toLowerCase();
  if (!lower.startsWith("bearer ")) return null;

  return authHeader.slice(7).trim();
}

/** Returns the response to send when the request lacks the admin secret, or null when it may proceed. */
export function rejectUnlessAdmin(request: Request) {
  const configuredSecret = process.env.ADMIN_INGEST_SECRET?.trim();
  if (!configuredSecret) {
    return NextResponse.json(
      { ok: false, error: "ADMIN_INGEST_SECRET is not configured." },
      { status: 500 },
    );
  }

  const providedSecret = extractProvidedSecret(request);
  if (!providedSecret || providedSecret !== configuredSecret) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  return null;
}
