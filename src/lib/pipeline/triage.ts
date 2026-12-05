import { randomUUID } from "node:crypto";
import { maskSensitiveInfo } from "@/lib/safety/mask";
import { sanitizeControlChars } from "@/lib/safety/validate";
import { extractWithGemini } from "./extractor";
import { extractWithFallback } from "./fallback";
import { prioritizeIncident } from "./prioritizer";
import { runPostExtractionPipeline } from "./postProcess";
import { SourceReport, TriageApiResponse, TriageItem } from "@/lib/types";

export async function triageMessages(
  rawMessages: string[],
  options?: { forceFallback?: boolean }
): Promise<TriageApiResponse> {
  let aiOffline = Boolean(options?.forceFallback);
  let offlineReason: string | undefined = options?.forceFallback
    ? "Fallback mode active (rate-limit backoff)."
    : undefined;

  const rawItems: TriageItem[] = await Promise.all(
    rawMessages.map(async (raw) => {
      const sanitized = sanitizeControlChars(raw).trim();
      const { maskedText, maskedCount } = maskSensitiveInfo(sanitized);

      let source: "gemini" | "fallback" = "gemini";
      let verified;

      if (options?.forceFallback) {
        source = "fallback";
        verified = extractWithFallback(maskedText);
      } else {
        try {
          verified = await extractWithGemini(maskedText);
        } catch (err) {
          source = "fallback";
          aiOffline = true;
          offlineReason =
            err instanceof Error ? err.message : "Gemini service unavailable.";
          verified = extractWithFallback(maskedText);
        }
      }

      const priorityDecision = prioritizeIncident(verified.extraction, maskedText);
      const id = randomUUID();
      const createdAt = new Date().toISOString();

      const report: SourceReport = {
        id,
        maskedMessage: maskedText,
        maskedPiiCount: maskedCount,
        extraction: verified.extraction,
        nulledFields: verified.nulledFields,
        source,
        promptVersion: verified.promptVersion,
        createdAt,
      };

      return {
        id,
        maskedMessage: maskedText,
        maskedPiiCount: maskedCount,
        extraction: verified.extraction,
        nulledFields: verified.nulledFields,
        priority: priorityDecision.priority,
        priorityReason: priorityDecision.priorityReason,
        lifeThreateningOverride: priorityDecision.lifeThreateningOverride,
        source,
        promptVersion: verified.promptVersion,
        status: "pending",
        createdAt,
        reports: [report],
        conflicts: [],
        possibleDuplicateIds: [],
        suggestedPlan: [],
        audit: { needsHumanVerification: false, reasons: [] },
      };
    })
  );

  return {
    items: runPostExtractionPipeline(rawItems),
    aiOffline,
    offlineReason,
  };
}
