import { ExtractionResult, TriageItem, UrgencyLevel } from "@/lib/types";

const URGENCY_RANK: Record<UrgencyLevel, number> = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

const CRITICAL_LIFE_THREAT_PATTERN =
  /\b(?:trapped|stuck|phanse|phase|atke|drowning|doob|dub|dube|collapse[ds]?|malbe|rubble|unconscious|behosh|not\s+breathing|saans|bleeding\s+heavily|heavy\s+bleeding|cardiac|heart\s+attack|electric\s+shock|electrocuted|fire|aag|agun|snake\s*bite)\b|फंसे|डूब|बेहोश|আটকে|ডুবে|অজ্ঞান/i;

const HIGH_LIFE_THREAT_PATTERN =
  /\b(?:bleeding|khoon|rokto|injured|ghayal|ahoto|fracture|pregnant|labor|infant|newborn|baby|elderly|oxygen|dialysis|insulin)\b|घायल|खून|রক্ত|আহত/i;

export interface PriorityDecision {
  priority: UrgencyLevel;
  priorityReason: string;
  lifeThreateningOverride: boolean;
}

/**
 * Deterministic prioritizer with safety guardrails so life-threatening cases
 * can never be ranked Low (and severe life-threats are promoted to Critical/High).
 */
export function prioritizeIncident(
  extraction: ExtractionResult,
  maskedMessage: string
): PriorityDecision {
  const baseUrgency: UrgencyLevel = extraction.urgency?.value ?? "Low";
  const combinedSignals = [
    maskedMessage,
    extraction.injuries?.value ?? "",
    extraction.reason,
  ].join(" ");

  const criticalMatch = combinedSignals.match(CRITICAL_LIFE_THREAT_PATTERN);
  if (criticalMatch) {
    const overridden = baseUrgency !== "Critical";
    return {
      priority: "Critical",
      lifeThreateningOverride: overridden,
      priorityReason: overridden
        ? `Safety guardrail promoted ${baseUrgency} → Critical due to life-threatening indicator ("${criticalMatch[0]}").`
        : `Critical life-threatening indicator detected ("${criticalMatch[0]}"). ${extraction.reason}`,
    };
  }

  const highMatch = combinedSignals.match(HIGH_LIFE_THREAT_PATTERN);
  if (highMatch && URGENCY_RANK[baseUrgency] < URGENCY_RANK.High) {
    return {
      priority: "High",
      lifeThreateningOverride: true,
      priorityReason: `Safety guardrail promoted ${baseUrgency} → High due to injury/vulnerability indicator ("${highMatch[0]}").`,
    };
  }

  // Large stranded group (>= 10 people) cannot be Low
  if (
    extraction.peopleCount &&
    extraction.peopleCount.value >= 10 &&
    baseUrgency === "Low"
  ) {
    return {
      priority: "High",
      lifeThreateningOverride: true,
      priorityReason: `Safety guardrail promoted Low → High for ${extraction.peopleCount.value} affected people.`,
    };
  }

  return {
    priority: baseUrgency,
    lifeThreateningOverride: false,
    priorityReason: extraction.reason,
  };
}

export function sortTriageQueue(items: TriageItem[]): TriageItem[] {
  return [...items].sort((a, b) => {
    const rankDiff = URGENCY_RANK[b.priority] - URGENCY_RANK[a.priority];
    if (rankDiff !== 0) return rankDiff;

    const peopleA = a.extraction.peopleCount?.value ?? 0;
    const peopleB = b.extraction.peopleCount?.value ?? 0;
    if (peopleB !== peopleA) return peopleB - peopleA;

    return b.extraction.confidence - a.extraction.confidence;
  });
}
