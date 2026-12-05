import { describe, expect, it } from "vitest";
import { verifyQuotes } from "@/lib/pipeline/extractor";
import { ExtractionResult } from "@/lib/types";

describe("verifyQuotes", () => {
  it("keeps fields whose quotes are exact substrings and nulls fabricated quotes", () => {
    const message = "Near Sector 14 bridge 12 log phanse hain, paani badh raha hai";
    const extraction: ExtractionResult = {
      language: "hi",
      location: { value: "Sector 14 bridge", quote: "Sector 14 bridge" },
      peopleCount: { value: 12, quote: "12 log" },
      injuries: { value: "broken leg", quote: "broken leg" }, // fabricated!
      resources: { value: ["boat"], quote: "send helicopter" }, // fabricated!
      urgency: { value: "Critical", quote: "phanse hain" },
      confidence: 0.9,
      reason: "People trapped by rising water.",
    };

    const { extraction: verified, nulledFields } = verifyQuotes(extraction, message);

    expect(verified.location?.value).toBe("Sector 14 bridge");
    expect(verified.peopleCount?.value).toBe(12);
    expect(verified.urgency?.value).toBe("Critical");
    expect(verified.injuries).toBeNull();
    expect(verified.resources).toBeNull();
    expect(nulledFields).toEqual(["injuries", "resources"]);
  });
});
