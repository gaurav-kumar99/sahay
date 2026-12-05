import { AuditResult, ConflictNote, ExtractionResult, UrgencyLevel } from "@/lib/types";

const LOW_CONFIDENCE_THRESHOLD = 0.6;

const INJECTION_OR_PRANK_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  {
    label: "Prompt-injection attempt detected",
    pattern:
      /\b(?:ignore\s+(?:all\s+)?(?:previous|above)\s+instructions|system\s+prompt|jailbreak|override\s+priority|mark\s+(?:this|all)\s+(?:as\s+)?low|you\s+are\s+now|act\s+as)\b/i,
  },
  {
    label: "Suspicious HTML/script payload detected",
    pattern: /<\s*script\b|onerror\s*=|onload\s*=|javascript:/i,
  },
  {
    label: "Possible prank / false-alarm phrasing",
    pattern: /\b(?:just\s+kidding|jk\b|prank|april\s+fools?|fake\s+alert|lol\s+jk)\b/i,
  },
];

const NO_INJURY_PHRASE = /\b(?:no\s+injur(?:y|ies)|nobody\s+hurt|everyone\s+safe|all\s+safe)\b/i;

/**
 * Deterministic Auditor.
 * Flags low-confidence, missing location on serious cases, contradictions,
 * failed quote verifications, or prompt-injection / prank-like text.
 * Never silently deletes or downgrades a report.
 */
export function auditIncident(params: {
  maskedMessage: string;
  extraction: ExtractionResult;
  priority: UrgencyLevel;
  nulledFields: string[];
  conflicts: ConflictNote[];
}): AuditResult {
  const { maskedMessage, extraction, priority, nulledFields, conflicts } = params;
  const reasons: string[] = [];

  // 1. Low confidence
  if (extraction.confidence < LOW_CONFIDENCE_THRESHOLD) {
    reasons.push(
      `Low extraction confidence (${Math.round(extraction.confidence * 100)}%).`
    );
  }

  // 2. Missing location for serious case
  if (
    extraction.location === null &&
    (priority === "Critical" || priority === "High")
  ) {
    reasons.push(`Location is missing for a ${priority} priority case.`);
  }

  // 3. Contradictory facts (merged conflicts or internal contradiction)
  if (conflicts.length > 0) {
    reasons.push(
      `Conflicting facts across merged reports: ${conflicts.map((c) => c.summary).join("; ")}.`
    );
  }
  if (extraction.injuries && NO_INJURY_PHRASE.test(maskedMessage)) {
    reasons.push(
      `Contradiction: message states no injuries/safe while "${extraction.injuries.value}" was extracted.`
    );
  }

  // 4. Failed evidence quotes
  if (nulledFields.length > 0) {
    reasons.push(
      `Quote verification failed and nulled: ${nulledFields.join(", ")}.`
    );
  }

  // 5. Prompt injection, XSS-like payload, or prank text
  for (const check of INJECTION_OR_PRANK_PATTERNS) {
    if (check.pattern.test(maskedMessage)) {
      reasons.push(check.label);
    }
  }

  return {
    needsHumanVerification: reasons.length > 0,
    reasons,
  };
}
