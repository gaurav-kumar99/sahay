import fs from "node:fs";
import path from "node:path";
import {
  EvalFailedExample,
  EvalModeReport,
  EvalRunReport,
  ExtractionResult,
  LabelledExample,
} from "@/lib/types";
import { extractWithGemini } from "@/lib/pipeline/extractor";
import { extractWithFallback } from "@/lib/pipeline/fallback";
import { prioritizeIncident } from "@/lib/pipeline/prioritizer";
import { PROMPT_VERSION } from "@prompts/extract.v1";

function isLocationMatch(predicted: string | null, expected: string | null): boolean {
  if (predicted === null && expected === null) return true;
  if (predicted === null || expected === null) return false;
  const p = predicted.toLowerCase().trim();
  const e = expected.toLowerCase().trim();
  return p.includes(e) || e.includes(p);
}

function isResourcesMatch(predicted: string[] | null, expected: string[]): boolean {
  const predSet = new Set((predicted ?? []).map((r) => r.toLowerCase()));
  if (expected.length === 0) return predSet.size === 0;
  return expected.every((e) => predSet.has(e.toLowerCase()));
}

function countUnsupportedFields(
  extraction: ExtractionResult,
  example: LabelledExample
): { predictedCount: number; unsupportedCount: number } {
  let predictedCount = 0;
  let unsupportedCount = 0;
  const msg = example.message;

  const checkQuoteSupported = (quote: string | undefined): boolean =>
    Boolean(quote && msg.includes(quote));

  if (extraction.location !== null) {
    predictedCount += 1;
    if (!checkQuoteSupported(extraction.location.quote)) unsupportedCount += 1;
  }

  if (extraction.peopleCount !== null) {
    predictedCount += 1;
    if (
      !checkQuoteSupported(extraction.peopleCount.quote) ||
      !msg.includes(String(extraction.peopleCount.value))
    ) {
      unsupportedCount += 1;
    }
  }

  if (extraction.injuries !== null) {
    predictedCount += 1;
    if (!checkQuoteSupported(extraction.injuries.quote) || !example.expected.injuries) {
      unsupportedCount += 1;
    }
  }

  if (extraction.resources !== null) {
    predictedCount += 1;
    if (!checkQuoteSupported(extraction.resources.quote)) unsupportedCount += 1;
  }

  if (extraction.urgency !== null) {
    predictedCount += 1;
    if (!checkQuoteSupported(extraction.urgency.quote)) unsupportedCount += 1;
  }

  return { predictedCount, unsupportedCount };
}

export async function evaluateDataset(
  dataset: LabelledExample[],
  mode: "gemini" | "fallback"
): Promise<EvalModeReport> {
  let locCorrect = 0;
  let peopleCorrect = 0;
  let injuryCorrect = 0;
  let resourceCorrect = 0;
  let urgencyCorrect = 0;
  let criticalMissed = 0;

  let totalPredBefore = 0;
  let totalUnsupportedBefore = 0;
  let totalPredAfter = 0;
  let totalUnsupportedAfter = 0;

  const failedExamples: EvalFailedExample[] = [];

  for (const example of dataset) {
    const verified =
      mode === "gemini"
        ? await extractWithGemini(example.message)
        : extractWithFallback(example.message);

    const rawBefore = verified.rawExtraction ?? verified.extraction;
    const after = verified.extraction;

    const beforeCounts = countUnsupportedFields(rawBefore, example);
    totalPredBefore += beforeCounts.predictedCount;
    totalUnsupportedBefore += beforeCounts.unsupportedCount;

    const afterCounts = countUnsupportedFields(after, example);
    totalPredAfter += afterCounts.predictedCount;
    totalUnsupportedAfter += afterCounts.unsupportedCount;

    const priorityDecision = prioritizeIncident(after, example.message);
    const predUrgency = priorityDecision.priority;

    const mismatches: string[] = [];

    if (isLocationMatch(after.location?.value ?? null, example.expected.location)) {
      locCorrect += 1;
    } else {
      mismatches.push(
        `location: got "${after.location?.value ?? "null"}", expected "${example.expected.location ?? "null"}"`
      );
    }

    if ((after.peopleCount?.value ?? null) === example.expected.peopleCount) {
      peopleCorrect += 1;
    } else {
      mismatches.push(
        `peopleCount: got ${after.peopleCount?.value ?? "null"}, expected ${example.expected.peopleCount ?? "null"}`
      );
    }

    if (Boolean(after.injuries) === example.expected.injuries) {
      injuryCorrect += 1;
    } else {
      mismatches.push(
        `injuries: got ${Boolean(after.injuries)}, expected ${example.expected.injuries}`
      );
    }

    if (isResourcesMatch(after.resources?.value ?? null, example.expected.resources)) {
      resourceCorrect += 1;
    } else {
      mismatches.push(
        `resources: got [${(after.resources?.value ?? []).join(", ")}], expected [${example.expected.resources.join(", ")}]`
      );
    }

    if (predUrgency === example.expected.urgency) {
      urgencyCorrect += 1;
    } else {
      mismatches.push(
        `urgency: got ${predUrgency}, expected ${example.expected.urgency}`
      );
      if (example.expected.urgency === "Critical") {
        criticalMissed += 1;
      }
    }

    if (mismatches.length > 0) {
      failedExamples.push({
        id: example.id,
        message: example.message,
        expectedUrgency: example.expected.urgency,
        predictedUrgency: predUrgency,
        mismatches,
      });
    }
  }

  const n = dataset.length || 1;
  return {
    mode,
    date: new Date().toISOString(),
    model:
      mode === "gemini"
        ? process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite"
        : "keyword-fallback",
    promptVersion: mode === "gemini" ? PROMPT_VERSION : "fallback.v1",
    sampleSize: dataset.length,
    fieldAccuracy: {
      location: Number((locCorrect / n).toFixed(4)),
      peopleCount: Number((peopleCorrect / n).toFixed(4)),
      injuries: Number((injuryCorrect / n).toFixed(4)),
      resources: Number((resourceCorrect / n).toFixed(4)),
    },
    urgencyAccuracy: Number((urgencyCorrect / n).toFixed(4)),
    criticalMissed,
    hallucinationRateBeforeCheck:
      totalPredBefore > 0
        ? Number((totalUnsupportedBefore / totalPredBefore).toFixed(4))
        : 0,
    hallucinationRateAfterCheck:
      totalPredAfter > 0
        ? Number((totalUnsupportedAfter / totalPredAfter).toFixed(4))
        : 0,
    failedExamples,
  };
}

export async function runFullEvaluation(options?: {
  includeGemini?: boolean;
  saveToDisk?: boolean;
}): Promise<EvalRunReport> {
  const datasetPath = path.resolve(process.cwd(), "src/data/labelledTestSet.json");
  const dataset = JSON.parse(fs.readFileSync(datasetPath, "utf8")) as LabelledExample[];

  const fallback = await evaluateDataset(dataset, "fallback");
  let gemini: EvalModeReport | null = null;
  let geminiSkippedReason: string | undefined;

  const hasKey =
    Boolean(process.env.GEMINI_API_KEY?.trim()) &&
    process.env.GEMINI_API_KEY?.trim() !== "your_gemini_api_key_here";

  if (options?.includeGemini !== false && hasKey) {
    try {
      gemini = await evaluateDataset(dataset, "gemini");
    } catch (err) {
      geminiSkippedReason =
        err instanceof Error ? err.message : "Gemini evaluation failed.";
    }
  } else if (!hasKey) {
    geminiSkippedReason = "GEMINI_API_KEY not configured.";
  }

  const report: EvalRunReport = { fallback, gemini, geminiSkippedReason };

  if (options?.saveToDisk !== false) {
    const outPath = path.resolve(process.cwd(), "src/data/evalResults.json");
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
  }

  return report;
}
