import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { triageMessages } from "@/lib/pipeline/triage";
import { TriageRequestSchema } from "@/lib/safety/validate";

describe("triageMessages (fallback + masking integration)", () => {
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
  });

  afterEach(() => {
    if (originalKey !== undefined) process.env.GEMINI_API_KEY = originalKey;
  });

  it("masks phone numbers, activates aiOffline fallback, and ranks Critical first", async () => {
    const res = await triageMessages([
      "Need tarpaulin at Ward 4 camp",
      "3 people trapped near Station Road, 1 unconscious. Call 9876543210",
    ]);

    expect(res.aiOffline).toBe(true);
    expect(res.items).toHaveLength(2);
    expect(res.items[0].priority).toBe("Critical");
    expect(res.items[0].maskedMessage).toContain("[PHONE_MASKED]");
    expect(res.items[0].maskedMessage).not.toContain("9876543210");
  });

  it("rejects empty or oversized input via TriageRequestSchema", () => {
    expect(TriageRequestSchema.safeParse({ messages: [] }).success).toBe(false);
    expect(
      TriageRequestSchema.safeParse({ messages: ["a".repeat(2001)] }).success
    ).toBe(false);
  });
});
