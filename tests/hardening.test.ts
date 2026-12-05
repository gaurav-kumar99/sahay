import { describe, expect, it } from "vitest";
import { maskSensitiveInfo } from "@/lib/safety/mask";
import { checkRateLimit, resetRateLimitStore } from "@/lib/safety/rateLimit";
import { TriageRequestSchema } from "@/lib/safety/validate";

describe("Phase 5 Hardening: multilingual digits, rate limit, oversized input", () => {
  it("masks Hindi (Devanagari) and Bengali digit phone and Aadhaar numbers", () => {
    const hindiMsg = "सहायता चाहिए, फोन ९८७६५४३२१० आधार १२३४ ५६७८ ९०१२";
    const hindiRes = maskSensitiveInfo(hindiMsg);
    expect(hindiRes.maskedText).toContain("[PHONE_MASKED]");
    expect(hindiRes.maskedText).toContain("[ID_MASKED]");
    expect(hindiRes.maskedText).not.toContain("९८७६५४३२१०");
    expect(hindiRes.maskedText).not.toContain("१२३४");
    expect(hindiRes.maskedCount).toBe(2);

    const bengaliMsg = "সাহায্য দরকার, ফোন ৯৮৭৬৫৪৩২১০ এবং ১২৩৪-৫৬৭৮-৯০১২";
    const bengaliRes = maskSensitiveInfo(bengaliMsg);
    expect(bengaliRes.maskedText).toContain("[PHONE_MASKED]");
    expect(bengaliRes.maskedText).toContain("[ID_MASKED]");
    expect(bengaliRes.maskedText).not.toContain("৯৮৭৬৫৪৩২১০");
    expect(bengaliRes.maskedCount).toBe(2);
  });

  it("enforces sliding-window rate limiting", () => {
    resetRateLimitStore();
    for (let i = 0; i < 3; i++) {
      expect(checkRateLimit("1.2.3.4", 3, 60_000, 1000).allowed).toBe(true);
    }
    const blocked = checkRateLimit("1.2.3.4", 3, 60_000, 1000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });

  it("rejects oversized messages and oversized bulk batches", () => {
    expect(
      TriageRequestSchema.safeParse({ messages: ["x".repeat(2001)] }).success
    ).toBe(false);
    expect(
      TriageRequestSchema.safeParse({
        messages: Array.from({ length: 51 }, () => "help"),
      }).success
    ).toBe(false);
  });
});
