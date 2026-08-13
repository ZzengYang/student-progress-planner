import { NextResponse } from "next/server";

function configuredOrigins() {
  return new Set(
    (process.env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((origin) => origin.trim().replace(/\/$/, ""))
      .filter(Boolean),
  );
}

export function rejectDisallowedOrigin(request: Request) {
  const allowed = configuredOrigins();
  if (allowed.size === 0) return null;

  const origin = request.headers.get("origin")?.replace(/\/$/, "");
  if (origin && allowed.has(origin)) return null;

  return NextResponse.json({ error: "请求来源不受信任" }, { status: 403 });
}

export function isReasonableHeader(value: string | null, maximum: number) {
  return !value || value.length <= maximum;
}
