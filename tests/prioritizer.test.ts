import { describe, expect, it } from "vitest";
import { prioritizeIncident, sortTriageQueue } from "@/lib/pipeline/prioritizer";
import { ExtractionResult, TriageItem } from "@/lib/types";

const baseExtraction: ExtractionResult = {
  language: "en",
  location: { value: "Station Road", quote: "Station Road" },
  peopleCount: null,
  injuries: null,
  resources: null,
  urgency: { value: "Low", quote: "need help" },
  confidence: 0.8,
  reason: "Model marked low.",
};

describe("prioritizeIncident", () => {
  it("never ranks life-threatening cases as Low", () => {
    const decision = prioritizeIncident(
      baseExtraction,
      "2 people trapped under rubble, 1 unconscious near Station Road"
    );
    expect(decision.priority).toBe("Critical");
    expect(decision.lifeThreateningOverride).toBe(true);
  });

  it("promotes large stranded groups from Low to High", () => {
    const decision = prioritizeIncident(
      {
        ...baseExtraction,
        peopleCount: { value: 15, quote: "15 people" },
      },
      "15 people stranded near Station Road"
    );
    expect(decision.priority).toBe("High");
    expect(decision.lifeThreateningOverride).toBe(true);
  });

  it("sorts Critical before High, Medium, and Low", () => {
    const makeItem = (id: string, priority: TriageItem["priority"]): TriageItem => ({
      id,
      maskedMessage: "msg",
      maskedPiiCount: 0,
      extraction: baseExtraction,
      nulledFields: [],
      priority,
      priorityReason: "reason",
      lifeThreateningOverride: false,
      source: "fallback",
      promptVersion: "fallback.v1",
      status: "pending",
      createdAt: new Date().toISOString(),
      reports: [],
      conflicts: [],
      possibleDuplicateIds: [],
      suggestedPlan: [],
      audit: { needsHumanVerification: false, reasons: [] },
    });

    const sorted = sortTriageQueue([
      makeItem("1", "Low"),
      makeItem("2", "Critical"),
      makeItem("3", "Medium"),
      makeItem("4", "High"),
    ]);

    expect(sorted.map((i) => i.priority)).toEqual(["Critical", "High", "Medium", "Low"]);
  });
});
