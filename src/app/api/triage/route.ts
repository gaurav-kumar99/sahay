import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/safety/rateLimit";
import { TriageRequestSchema } from "@/lib/safety/validate";
import { triageMessages } from "@/lib/pipeline/triage";

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip") ?? "local";
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = checkRateLimit(ip);

  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before submitting more messages." },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil(rate.resetMs / 1000)),
        },
      }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = TriageRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed.",
        details: parsed.error.issues.map((i) => i.message),
      },
      { status: 400 }
    );
  }

  const result = await triageMessages(parsed.data.messages, {
    forceFallback: parsed.data.forceFallback,
  });
  return NextResponse.json(result, {
    status: 200,
    headers: {
      "X-RateLimit-Remaining": String(rate.remaining),
    },
  });
}
