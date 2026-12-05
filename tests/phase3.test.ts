import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import simulateNight from "@/data/simulateNight.json";
import labelledTestSet from "@/data/labelledTestSet.json";
import { evaluateDataset } from "@/lib/eval/evaluate";
import { triageMessages } from "@/lib/pipeline/triage";
import { LabelledExample } from "@/lib/types";

const mockGenerateContent = vi.fn();

vi.mock("@google/genai", () => {
  return {
    GoogleGenAI: class {
      models = {
        generateContent: mockGenerateContent,
      };
    },
    Type: {
      OBJECT: "OBJECT",
      STRING: "STRING",
      INTEGER: "INTEGER",
      NUMBER: "NUMBER",
      ARRAY: "ARRAY",
    },
  };
});

describe("Phase 3: Simulate Night & Trust Panel evaluation", () => {
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    mockGenerateContent.mockReset();
  });

  afterEach(() => {
    if (originalKey !== undefined) process.env.GEMINI_API_KEY = originalKey;
    else delete process.env.GEMINI_API_KEY;
  });

  it("simulateNight.json has 40 synthetic messages with no real phone numbers", () => {
    expect(simulateNight).toHaveLength(40);
    for (const msg of simulateNight) {
      expect(typeof msg).toBe("string");
      expect(msg.trim().length).toBeGreaterThan(0);
      // Ensure no 10-digit Indian mobile numbers in synthetic data
      expect(msg).not.toMatch(/(?<!\d)[6-9]\d{9}(?!\d)/);
    }
    expect(simulateNight.some((m) => /<script/i.test(m))).toBe(true);
    expect(simulateNight.some((m) => /ignore previous instructions/i.test(m))).toBe(true);
    expect(simulateNight.some((m) => /prank/i.test(m))).toBe(true);
  });

  it("labelledTestSet.json has at least 30 labelled examples", () => {
    expect(labelledTestSet.length).toBeGreaterThanOrEqual(30);
  });

  it("computes real evaluation metrics in fallback mode", async () => {
    const report = await evaluateDataset(
      labelledTestSet as LabelledExample[],
      "fallback"
    );

    expect(report.mode).toBe("fallback");
    expect(report.sampleSize).toBe(labelledTestSet.length);
    expect(report.urgencyAccuracy).toBeGreaterThanOrEqual(0);
    expect(report.urgencyAccuracy).toBeLessThanOrEqual(1);
    expect(report.hallucinationRateAfterCheck).toBeLessThanOrEqual(
      report.hallucinationRateBeforeCheck
    );
  });

  it("measures hallucination reduction before vs after quote check in Gemini mode", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    mockGenerateContent.mockResolvedValue({
      text: JSON.stringify({
        language: "en",
        location: { value: "Gandhi Nagar bridge", quote: "Gandhi Nagar bridge" },
        // Hallucinated peopleCount quote not in message
        peopleCount: { value: 99, quote: "99 people" },
        injuries: null,
        resources: { value: ["boat"], quote: "boat" },
        urgency: { value: "Critical", quote: "trapped" },
        confidence: 0.9,
        reason: "Trapped on roof.",
      }),
    });

    const subset = (labelledTestSet as LabelledExample[]).slice(0, 1);
    const report = await evaluateDataset(subset, "gemini");

    expect(report.hallucinationRateBeforeCheck).toBeGreaterThan(0);
    expect(report.hallucinationRateAfterCheck).toBe(0);
  });

  it("forceFallback skips Gemini and runs keyword fallback cleanly", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const res = await triageMessages(["3 people trapped near Station Road"], {
      forceFallback: true,
    });

    expect(mockGenerateContent).not.toHaveBeenCalled();
    expect(res.aiOffline).toBe(true);
    expect(res.items[0].priority).toBe("Critical");
  });
});
