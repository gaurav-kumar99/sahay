import { describe, expect, it } from "vitest";
import { extractWithFallback } from "@/lib/pipeline/fallback";

describe("extractWithFallback", () => {
  it("extracts romanized Hindi with exact quotes", () => {
    const msg = "Sector 14 bridge ke paas 12 log phanse hain, 2 ghayal hain, boat bhejo";
    const { extraction, nulledFields } = extractWithFallback(msg);

    expect(extraction.language).toBe("hi");
    expect(extraction.peopleCount?.value).toBe(12);
    expect(extraction.injuries).not.toBeNull();
    expect(extraction.resources?.value).toContain("boat");
    expect(extraction.urgency?.value).toBe("Critical");
    expect(nulledFields).toEqual([]);
  });

  it("extracts Bengali script with exact quotes", () => {
    const msg = "রামনগর স্কুলের কাছে বন্যার জল, ১৫ জন লোক আটকে আছে, নৌকা দরকার";
    const { extraction } = extractWithFallback(msg);

    expect(extraction.language).toBe("bn");
    expect(extraction.resources?.value).toContain("boat");
    expect(extraction.urgency?.value).toBe("Critical");
  });
});
