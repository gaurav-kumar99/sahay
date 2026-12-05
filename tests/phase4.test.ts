import { describe, expect, it } from "vitest";
import { getTranslations } from "@/i18n";
import { clearItemPin, getVerifiedMapPins, setItemPin } from "@/lib/pipeline/mapPins";
import { TriageItem } from "@/lib/types";

function makeBaseItem(overrides: Partial<TriageItem> = {}): TriageItem {
  return {
    id: "m1",
    maskedMessage: "Flood near Sector 14 bridge",
    maskedPiiCount: 0,
    extraction: {
      language: "en",
      location: { value: "Sector 14 bridge", quote: "Sector 14 bridge" },
      peopleCount: null,
      injuries: null,
      resources: null,
      urgency: { value: "High", quote: "Flood" },
      confidence: 0.9,
      reason: "Flood reported.",
    },
    nulledFields: [],
    priority: "High",
    priorityReason: "Flood reported.",
    lifeThreateningOverride: false,
    source: "fallback",
    promptVersion: "fallback.v1",
    status: "pending",
    createdAt: "2026-12-05T12:00:00Z",
    reports: [],
    conflicts: [],
    possibleDuplicateIds: [],
    suggestedPlan: [],
    audit: { needsHumanVerification: false, reasons: [] },
    ...overrides,
  };
}

describe("Phase 4: i18n and Verified Map Pins", () => {
  it("provides distinct English, Hindi, and Bengali UI translations including disclaimer", () => {
    const en = getTranslations("en");
    const hi = getTranslations("hi");
    const bn = getTranslations("bn");

    expect(en.disclaimer).toContain("Decision-support prototype");
    expect(hi.disclaimer).not.toBe(en.disclaimer);
    expect(bn.disclaimer).not.toBe(en.disclaimer);
    expect(hi.queue.confirm).toBeTruthy();
    expect(bn.queue.confirm).toBeTruthy();
    expect(hi.voice.privacyNote).toBeTruthy();
    expect(bn.voice.privacyNote).toBeTruthy();
  });

  it("plots only operator-verified (confirmed/edited) items with explicit pins and removes pins on reject/clear", () => {
    const pendingItem = makeBaseItem({
      id: "pending-1",
      status: "pending",
      verifiedPin: { lat: 22.57, lng: 88.36 },
    });
    const confirmedItem = makeBaseItem({
      id: "confirmed-1",
      status: "confirmed",
    });

    // Pending item is never plotted even if pin was set
    expect(getVerifiedMapPins([pendingItem, confirmedItem])).toHaveLength(0);

    // Operator places pin on confirmed item
    const withPin = setItemPin([pendingItem, confirmedItem], "confirmed-1", {
      lat: 22.5726,
      lng: 88.3639,
    });
    const pins = getVerifiedMapPins(withPin);
    expect(pins).toHaveLength(1);
    expect(pins[0].id).toBe("confirmed-1");
    expect(pins[0].lat).toBe(22.5726);

    // Clearing pin (e.g. on location edit or reject) removes it
    const cleared = clearItemPin(withPin, "confirmed-1");
    expect(getVerifiedMapPins(cleared)).toHaveLength(0);
  });
});
