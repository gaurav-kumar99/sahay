import { ExtractionResult, SuggestedAction, UrgencyLevel } from "@/lib/types";

/**
 * Deterministic advisory planner.
 * Suggests teams and resources in priority order based ONLY on verified
 * extracted facts. Never dispatches.
 */
export function planIncident(
  extraction: ExtractionResult,
  priority: UrgencyLevel
): SuggestedAction[] {
  const suggestions: SuggestedAction[] = [];
  const resources = new Set((extraction.resources?.value ?? []).map((r) => r.toLowerCase()));
  const locNote = extraction.location ? ` at ${extraction.location.value}` : "";
  const peopleNote = extraction.peopleCount
    ? `${extraction.peopleCount.value} people affected`
    : "affected individuals";

  let order = 1;

  // 1. Immediate life-safety / medical trauma
  if (extraction.injuries || resources.has("ambulance") || resources.has("medical")) {
    const injuryDetail = extraction.injuries
      ? `Injuries reported ("${extraction.injuries.value}")`
      : "Medical support requested";
    suggestions.push({
      teamOrResource: "Ambulance & Medical Trauma Team",
      priorityOrder: order++,
      reason: `${injuryDetail}${locNote}.`,
      label: "Suggestion only",
    });
  }

  // 2. Water / flood rescue
  if (resources.has("boat")) {
    suggestions.push({
      teamOrResource: "Water Rescue Boat Unit",
      priorityOrder: order++,
      reason: `Boat/flood rescue needed for ${peopleNote}${locNote}.`,
      label: "Suggestion only",
    });
  }

  // 3. Structural / trapped rescue
  if (resources.has("rescue team") || priority === "Critical") {
    suggestions.push({
      teamOrResource: "NDRF / SDRF Search & Rescue Team",
      priorityOrder: order++,
      reason: `${priority} priority incident involving ${peopleNote}${locNote}.`,
      label: "Suggestion only",
    });
  }

  // 4. Relief supplies (water, food, shelter)
  const reliefNeeds = ["water", "food", "shelter"].filter((r) => resources.has(r));
  if (reliefNeeds.length > 0) {
    suggestions.push({
      teamOrResource: `Relief Supply Kit (${reliefNeeds.join(", ")})`,
      priorityOrder: order++,
      reason: `Verified request for ${reliefNeeds.join(", ")}${locNote}.`,
      label: "Suggestion only",
    });
  }

  // 5. Fallback verification / scout if no specific resources were extracted
  if (suggestions.length === 0) {
    suggestions.push({
      teamOrResource: "Field Verification / Rapid Assessment Unit",
      priorityOrder: 1,
      reason: `No specific resources extracted; verify situation${locNote}.`,
      label: "Suggestion only",
    });
  }

  return suggestions;
}
