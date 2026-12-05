import {
  ConflictNote,
  SourceReport,
  TriageItem,
  UrgencyLevel,
} from "@/lib/types";
import { prioritizeIncident } from "./prioritizer";

const URGENCY_RANK: Record<UrgencyLevel, number> = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

const ABBREVIATION_MAP: Record<string, string> = {
  sec: "sector",
  sect: "sector",
  rd: "road",
  brg: "bridge",
  hosp: "hospital",
  stn: "station",
  blk: "block",
  nr: "near",
};

const STOP_WORDS = new Set([
  "near",
  "at",
  "in",
  "from",
  "the",
  "ke",
  "paas",
  "mein",
  "me",
  "kache",
  "area",
]);

const SCRIPT_PHRASE_MAP: Array<[RegExp, string]> = [
  [/रामनगर|রামনগর/g, "ramnagar"],
  [/सेक्टर|সেক্টর/g, "sector"],
  [/वार्ड|ওয়ার্ড|ওয়ার্ড/g, "ward"],
  [/ब्रिज|ব্রিজ|पुल|সেতু/g, "bridge"],
  [/स्टेशन|স্টেশন/g, "station"],
  [/स्कूल|স্কুল/g, "school"],
  [/अस्पताल|হাসপাতাল/g, "hospital"],
  [/रोड|রোড|सड़क|রাস্তা/g, "road"],
  [/बाजार|বাজার/g, "bazar"],
  [/घाट|ঘাট/g, "ghat"],
];

export function normalizeLocation(raw: string): string {
  let text = raw.toLowerCase().trim();
  for (const [pattern, replacement] of SCRIPT_PHRASE_MAP) {
    text = text.replace(pattern, ` ${replacement} `);
  }
  text = text.replace(/[^\p{L}\p{N}\s]/gu, " ");
  const tokens = text
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => ABBREVIATION_MAP[t] ?? t)
    .filter((t) => !STOP_WORDS.has(t));
  return tokens.join(" ");
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

type LocationMatch = "exact" | "fuzzy" | "none";

export function compareLocations(
  locA: string | null | undefined,
  locB: string | null | undefined
): LocationMatch {
  if (!locA || !locB) return "none";

  const normA = normalizeLocation(locA);
  const normB = normalizeLocation(locB);
  if (!normA || !normB) return "none";
  if (normA === normB) return "exact";

  const tokensA = new Set(normA.split(" "));
  const tokensB = new Set(normB.split(" "));
  const intersection = [...tokensA].filter((t) => tokensB.has(t)).length;
  const union = new Set([...tokensA, ...tokensB]).size;
  const jaccard = union > 0 ? intersection / union : 0;

  // Numbers in location (e.g. Sector 14 vs Sector 15) must not fuzzy-merge as exact
  const numsA = normA.match(/\d+/g)?.join(",") ?? "";
  const numsB = normB.match(/\d+/g)?.join(",") ?? "";
  if (numsA && numsB && numsA !== numsB) {
    return "none";
  }

  if (jaccard >= 0.5) return "fuzzy";
  if (normA.length >= 5 && normB.length >= 5 && levenshtein(normA, normB) <= 2) {
    return "fuzzy";
  }
  return "none";
}

function getIncidentCategories(item: TriageItem): Set<string> {
  const categories = new Set<string>();
  const text = [
    item.maskedMessage,
    item.extraction.injuries?.value ?? "",
    ...(item.extraction.resources?.value ?? []),
  ]
    .join(" ")
    .toLowerCase();

  if (/\b(?:flood|water|pani|jol|boat|nauka|drown|doob|dub|bonna)\b|बाढ़|বন্যা|নৌকা/.test(text)) {
    categories.add("flood_water");
  }
  if (/\b(?:trapped|stuck|phanse|atke|collapse|rubble|malbe|rescue)\b|फंसे|আটকে/.test(text)) {
    categories.add("collapse_trapped");
  }
  if (/\b(?:fire|aag|agun|burn)\b|आग|আগুন/.test(text)) {
    categories.add("fire");
  }
  if (/\b(?:injur|ghayal|ahoto|bleed|khoon|rokto|unconscious|behosh|ambulance|doctor|medic)\b|घायल|खून|রক্ত/.test(text)) {
    categories.add("medical");
  }
  if (/\b(?:food|khana|khabar|ration|shelter|tent|tarpaulin|water|pani|jol)\b|खाना|খাবার/.test(text)) {
    categories.add("relief_supply");
  }

  return categories;
}

export function areIncidentsCompatible(a: TriageItem, b: TriageItem): boolean {
  const catsA = getIncidentCategories(a);
  const catsB = getIncidentCategories(b);
  if (catsA.size === 0 || catsB.size === 0) return false;
  for (const c of catsA) {
    if (catsB.has(c)) return true;
  }
  return false;
}

export function detectConflicts(reports: SourceReport[]): ConflictNote[] {
  const conflicts: ConflictNote[] = [];

  const peopleValues = Array.from(
    new Set(
      reports
        .map((r) => r.extraction.peopleCount?.value)
        .filter((v): v is number => typeof v === "number")
    )
  );
  if (peopleValues.length > 1) {
    const sorted = [...peopleValues].sort((a, b) => a - b);
    conflicts.push({
      field: "peopleCount",
      values: sorted.map(String),
      summary: `${sorted.join(" vs ")} people`,
    });
  }

  const urgencyValues = Array.from(
    new Set(
      reports
        .map((r) => r.extraction.urgency?.value)
        .filter((v): v is UrgencyLevel => Boolean(v))
    )
  );
  if (urgencyValues.length > 1) {
    conflicts.push({
      field: "urgency",
      values: urgencyValues,
      summary: `Urgency: ${urgencyValues.join(" vs ")}`,
    });
  }

  return conflicts;
}

function mergeTwoItems(base: TriageItem, incoming: TriageItem): TriageItem {
  const reports: SourceReport[] = [...base.reports, ...incoming.reports];
  const conflicts = detectConflicts(reports);

  const primary =
    URGENCY_RANK[incoming.priority] > URGENCY_RANK[base.priority] ? incoming : base;

  const maxPeople = reports.reduce<SourceReport["extraction"]["peopleCount"]>(
    (best, r) => {
      if (!r.extraction.peopleCount) return best;
      if (!best || r.extraction.peopleCount.value > best.value) {
        return r.extraction.peopleCount;
      }
      return best;
    },
    null
  );

  const mergedResources = Array.from(
    new Set(reports.flatMap((r) => r.extraction.resources?.value ?? []))
  );
  const firstResourceQuote = reports.find((r) => r.extraction.resources)?.extraction
    .resources?.quote;

  const mergedInjuries =
    base.extraction.injuries ?? incoming.extraction.injuries ?? null;

  const preserveEdited = base.operatorEdited || incoming.operatorEdited;
  const preservedStatus = base.operatorEdited
    ? base.status
    : incoming.operatorEdited
      ? incoming.status
      : primary.status;

  return {
    ...primary,
    id: base.id,
    maskedMessage: base.maskedMessage,
    maskedPiiCount: reports.reduce((sum, r) => sum + r.maskedPiiCount, 0),
    reports,
    conflicts,
    operatorEdited: preserveEdited,
    status: preservedStatus,
    extraction: {
      ...primary.extraction,
      location: base.extraction.location ?? incoming.extraction.location,
      peopleCount: maxPeople,
      injuries: mergedInjuries,
      resources:
        mergedResources.length > 0 && firstResourceQuote
          ? { value: mergedResources, quote: firstResourceQuote }
          : null,
    },
    priorityReason: `${reports.length} reports merged at ${
      (base.extraction.location ?? incoming.extraction.location)?.value ?? "location"
    }. ${primary.priorityReason}`,
  };
}

/**
 * Deduplicate items only when BOTH have matching location evidence AND
 * compatible incident type/need. Unsure matches are marked as possibleDuplicateIds.
 */
export function dedupeIncidents(items: TriageItem[]): TriageItem[] {
  const result: TriageItem[] = [];

  for (const item of items) {
    const itemLoc = item.extraction.location?.value ?? null;

    if (!itemLoc) {
      result.push({
        ...item,
        possibleDuplicateIds: [],
        possibleDuplicateReason: undefined,
      });
      continue;
    }

    let merged = false;
    for (let i = 0; i < result.length; i++) {
      const existing = result[i];
      const existingLoc = existing.extraction.location?.value ?? null;
      const locMatch = compareLocations(existingLoc, itemLoc);

      if (locMatch === "exact" && areIncidentsCompatible(existing, item)) {
        result[i] = mergeTwoItems(existing, item);
        merged = true;
        break;
      }
    }

    if (!merged) {
      const possibleIds: string[] = [];
      let possibleReason: string | undefined;

      for (const existing of result) {
        const existingLoc = existing.extraction.location?.value ?? null;
        const locMatch = compareLocations(existingLoc, itemLoc);
        if (locMatch === "fuzzy" || (locMatch === "exact" && !areIncidentsCompatible(existing, item))) {
          possibleIds.push(existing.id);
          possibleReason =
            locMatch === "fuzzy"
              ? `Possible duplicate: similar location ("${itemLoc}" ~ "${existingLoc}")`
              : `Possible duplicate: same location ("${itemLoc}") with different incident type`;
        }
      }

      result.push({
        ...item,
        possibleDuplicateIds: possibleIds,
        possibleDuplicateReason: possibleReason,
      });
    }
  }

  return result;
}

/**
 * Unmerge a multi-report incident back into individual 1-report items.
 */
export function unmergeIncident(item: TriageItem): TriageItem[] {
  if (item.reports.length <= 1) return [item];

  return item.reports.map((report) => {
    const priorityDecision = prioritizeIncident(
      report.extraction,
      report.maskedMessage
    );
    return {
      id: report.id || globalThis.crypto.randomUUID(),
      maskedMessage: report.maskedMessage,
      maskedPiiCount: report.maskedPiiCount,
      extraction: report.extraction,
      nulledFields: report.nulledFields,
      priority: priorityDecision.priority,
      priorityReason: priorityDecision.priorityReason,
      lifeThreateningOverride: priorityDecision.lifeThreateningOverride,
      source: report.source,
      promptVersion: report.promptVersion,
      status: "pending",
      createdAt: report.createdAt,
      reports: [report],
      conflicts: [],
      possibleDuplicateIds: [],
      suggestedPlan: [],
      audit: { needsHumanVerification: false, reasons: [] },
    };
  });
}
