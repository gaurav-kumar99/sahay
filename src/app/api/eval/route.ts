import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { runFullEvaluation } from "@/lib/eval/evaluate";

const SAVED_EVAL_PATH = path.resolve(process.cwd(), "src/data/evalResults.json");

export async function GET() {
  if (!fs.existsSync(SAVED_EVAL_PATH)) {
    return NextResponse.json({ report: null }, { status: 200 });
  }
  try {
    const raw = fs.readFileSync(SAVED_EVAL_PATH, "utf8");
    return NextResponse.json({ report: JSON.parse(raw) }, { status: 200 });
  } catch {
    return NextResponse.json({ report: null }, { status: 200 });
  }
}

export async function POST(req: NextRequest) {
  let includeGemini = true;
  try {
    const body = (await req.json()) as { includeGemini?: boolean };
    if (typeof body.includeGemini === "boolean") {
      includeGemini = body.includeGemini;
    }
  } catch {
    // default includeGemini = true
  }

  const report = await runFullEvaluation({ includeGemini, saveToDisk: true });
  return NextResponse.json({ report }, { status: 200 });
}
