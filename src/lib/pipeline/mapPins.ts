import { TriageItem } from "@/lib/types";

export interface VerifiedMapPin {
  id: string;
  lat: number;
  lng: number;
  locationLabel: string;
  priority: TriageItem["priority"];
}

/**
 * Only return pins for items that have been verified (confirmed or edited)
 * AND explicitly pinned by the operator. Never guesses or auto-geocodes.
 */
export function getVerifiedMapPins(items: TriageItem[]): VerifiedMapPin[] {
  return items
    .filter(
      (item) =>
        (item.status === "confirmed" || item.status === "edited") &&
        item.verifiedPin !== undefined
    )
    .map((item) => ({
      id: item.id,
      lat: item.verifiedPin!.lat,
      lng: item.verifiedPin!.lng,
      locationLabel: item.extraction.location?.value ?? "Verified location",
      priority: item.priority,
    }));
}

export function setItemPin(
  items: TriageItem[],
  id: string,
  pin: { lat: number; lng: number }
): TriageItem[] {
  return items.map((item) =>
    item.id === id ? { ...item, verifiedPin: pin } : item
  );
}

export function clearItemPin(items: TriageItem[], id: string): TriageItem[] {
  return items.map((item) =>
    item.id === id ? { ...item, verifiedPin: undefined } : item
  );
}
