import { randomUUID } from "node:crypto";
import { maskSensitiveInfo } from "@/lib/safety/mask";
import { sanitizeControlChars } from "@/lib/safety/validate";
import { extractWithGemini } from "./extractor";
import { extractWithFallback } from "./fallback";
import { prioritizeIncident, sortTriageQueue } from "./prioritizer";
import { TriageApiResponse, TriageItem } from "@/lib/types";

export async function triageMessages(rawMessages: string[]): Promise<TriageApiResponse> {
  let aiOffline = false;
  let offlineReason: string | undefined;

  const items: TriageItem[] = await Promise.all(
    rawMessages.map(async (raw) => {
      const sanitized = sanitizeControlChars(raw).trim();
      const { maskedText, maskedCount } = maskSensitiveInfo(sanitized);

      let source: "gemini" | "fallback" = "gemini";
      let verified;

      try {
        verified = await extractWithGemini(maskedText);
      } catch (err) {
        source = "fallback";
        aiOffline = true;
        offlineReason =
          err instanceof Error ? err.message : "Gemini service unavailable.";
        verified = extractWithFallback(maskedText);
      }

      const priorityDecision = prioritizeIncident(verified.extraction, maskedText);

      return {
        id: randomUUID(),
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
        createdAt: new Date().toISOString(),
      };
    })
  );

  return {
    items: sortTriageQueue(items),
    aiOffline,
    offlineReason,
  };
}
