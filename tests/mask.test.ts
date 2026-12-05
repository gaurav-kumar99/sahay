import { describe, expect, it } from "vitest";
import { maskSensitiveInfo } from "@/lib/safety/mask";

describe("maskSensitiveInfo", () => {
  it("masks Indian mobile numbers and +91 numbers", () => {
    const res = maskSensitiveInfo("Help at Ward 4, call +91 98765 43210 or 8765432109");
    expect(res.maskedText).not.toContain("98765");
    expect(res.maskedText).not.toContain("8765432109");
    expect(res.maskedText).toContain("[PHONE_MASKED]");
    expect(res.maskedCount).toBe(2);
  });

  it("masks Aadhaar and PAN IDs", () => {
    const res = maskSensitiveInfo("Aadhaar 1234 5678 9012, PAN ABCDE1234F");
    expect(res.maskedText).not.toContain("1234 5678 9012");
    expect(res.maskedText).not.toContain("ABCDE1234F");
    expect(res.maskedText).toContain("[ID_MASKED]");
    expect(res.maskedCount).toBe(2);
  });

  it("does not mask people counts or ward numbers", () => {
    const res = maskSensitiveInfo("Ward 14 bridge ke paas 25 log phanse hain");
    expect(res.maskedText).toBe("Ward 14 bridge ke paas 25 log phanse hain");
    expect(res.maskedCount).toBe(0);
  });
});
