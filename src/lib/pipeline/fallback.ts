import { ExtractionResult, Language, UrgencyLevel } from "@/lib/types";
import { verifyQuotes } from "./extractor";

const HINDI_ROMAN_TOKENS = [
  "bachao",
  "madad",
  "pani",
  "khana",
  "log",
  "phase",
  "phanse",
  "ghayal",
  "khoon",
  "behosh",
  "doob",
  "dub",
  "aag",
  "paas",
  "mein",
  "hai",
  "hain",
  "jaldi",
];

const BENGALI_ROMAN_TOKENS = [
  "bachan",
  "sahajjo",
  "jol",
  "khabar",
  "lok",
  "atke",
  "ahoto",
  "rokto",
  "dube",
  "agun",
  "kache",
  "ache",
  "taratari",
  "bonna",
];

export function detectLanguageFallback(text: string): Language {
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hasBengali = /[\u0980-\u09FF]/.test(text);
  const lower = text.toLowerCase();
  const hasHindiRoman = HINDI_ROMAN_TOKENS.some((t) =>
    new RegExp(`\\b${t}\\b`, "i").test(lower)
  );
  const hasBengaliRoman = BENGALI_ROMAN_TOKENS.some((t) =>
    new RegExp(`\\b${t}\\b`, "i").test(lower)
  );

  const hasLatin = /[a-zA-Z]{3,}/.test(text);
  const hiSignal = hasDevanagari || hasHindiRoman;
  const bnSignal = hasBengali || hasBengaliRoman;

  if (hiSignal && bnSignal) return "mixed";
  if (hiSignal) return hasLatin && !hasHindiRoman ? "mixed" : "hi";
  if (bnSignal) return hasLatin && !hasBengaliRoman ? "mixed" : "bn";
  if (hasLatin) return "en";
  return "unknown";
}

function findFirstMatch(text: string, patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    const m = text.match(pattern);
    if (m && m[0]) {
      return m[0].trim();
    }
  }
  return null;
}

const RESOURCE_KEYWORDS: Array<{ label: string; pattern: RegExp }> = [
  { label: "boat", pattern: /\b(?:boats?|nauka|nao|nav)\b|नाव|নৌকা/i },
  { label: "ambulance", pattern: /\b(?:ambulance)\b|एम्बुलेंस|অ্যাম্বুলেন্স/i },
  { label: "medical", pattern: /\b(?:doctor|medic(?:ine|al)|first\s*aid|dawai|osudh|oxygen)\b|दवाई|डॉक्टर|ওষুধ|ডাক্তার/i },
  { label: "rescue team", pattern: /\b(?:rescue|ndrf|sdrf|fire\s*brigade|stretcher)\b|बचाव|উদ্ধার/i },
  { label: "water", pattern: /\b(?:water|pani|jol|drinking\s*water)\b|पानी|জল/i },
  { label: "food", pattern: /\b(?:food|ration|khana|khabar|milk|doodh|dudh)\b|खाना|খাবার/i },
  { label: "shelter", pattern: /\b(?:shelter|tent|tarpaulin|blanket|kambal)\b|तिरपाल|আশ্রয়/i },
];

/**
 * Deterministic keyword-based fallback extractor when Gemini is unavailable
 * or returns invalid output. Every non-null field includes an exact quote.
 */
export function extractWithFallback(maskedMessage: string): {
  extraction: ExtractionResult;
  nulledFields: string[];
  promptVersion: string;
} {
  const language = detectLanguageFallback(maskedMessage);

  // Location extraction with exact quote (prefer specific landmarks/prepositions; avoid "in flood")
  const locationQuote = findFirstMatch(maskedMessage, [
    /\b(?:near|at|ward|sector|sec|block|village|gram|bridge|school|hospital|station)\s+[A-Za-z0-9\u0900-\u09FF][A-Za-z0-9\u0900-\u09FF\s-]{1,35}/i,
    /\b(?:in|from)\s+(?!flood\b|water\b|danger\b|pain\b|trouble\b)[A-Za-z0-9\u0900-\u09FF][A-Za-z0-9\u0900-\u09FF\s-]{1,35}/i,
    /[A-Za-z0-9\u0900-\u09FF]{2,25}\s+(?:ke\s+paas|mein|me|kache|para|ghat|bazar|nagar|ganj|pur)\b/i,
  ]);

  // People count extraction with exact quote
  let peopleCount: ExtractionResult["peopleCount"] = null;
  const peopleMatch = maskedMessage.match(
    /\b(\d{1,4})\s*(?:people|persons?|pax|log|lok|children|bacche|bachche|kids|families|family|stranded|trapped|injured)\b/i
  );
  if (peopleMatch) {
    const count = Number.parseInt(peopleMatch[1], 10);
    if (Number.isInteger(count) && count > 0) {
      peopleCount = { value: count, quote: peopleMatch[0] };
    }
  }

  // Injuries extraction with exact quote
  const injuryQuote = findFirstMatch(maskedMessage, [
    /\b(?:unconscious|behosh|not\s+breathing|bleeding|khoon|rokto|fracture|broken|burn|burns|injured|ghayal|ahoto|critical|serious|hurt)\b/i,
    /घायल|बेहोश|खून|आहत|রক্ত|অজ্ঞান/,
  ]);

  // Resources extraction with exact quote
  const matchedResources: string[] = [];
  let resourceQuote: string | null = null;
  for (const item of RESOURCE_KEYWORDS) {
    const m = maskedMessage.match(item.pattern);
    if (m && m[0]) {
      matchedResources.push(item.label);
      if (!resourceQuote) resourceQuote = m[0];
    }
  }

  // Urgency extraction with exact quote
  const criticalQuote = findFirstMatch(maskedMessage, [
    /\b(?:trapped|stuck|phanse|phase|atke|drowning|doob|dub|dube|collapsed?|malbe|rubble|unconscious|behosh|not\s+breathing|bleeding|khoon|rokto|fire|aag|agun|sos|urgent|immediately|critical|dying)\b/i,
    /फंसे|डूब|बेहोश|आग|बचाओ|আটকে|ডুবে|আগুন|বাঁচান/,
  ]);
  const highQuote = findFirstMatch(maskedMessage, [
    /\b(?:injured|ghayal|ahoto|flood(?:ed|ing)?|water\s*rising|bonna|no\s+food|no\s+water|stranded|pregnant|infant|elderly|help|bachao|madad|bachan|sahajjo)\b/i,
    /बाढ़|मदद|বন্যা|সাহায্য/,
  ]);
  const mediumQuote = findFirstMatch(maskedMessage, [
    /\b(?:need|tarpaulin|shelter|ration|power\s*out|road\s*blocked|medicine|dawai|osudh)\b/i,
  ]);

  let urgency: ExtractionResult["urgency"] = null;
  if (criticalQuote) {
    urgency = { value: "Critical", quote: criticalQuote };
  } else if (highQuote) {
    urgency = { value: "High", quote: highQuote };
  } else if (mediumQuote) {
    urgency = { value: "Medium", quote: mediumQuote };
  }

  const rawExtraction: ExtractionResult = {
    language,
    location: locationQuote ? { value: locationQuote, quote: locationQuote } : null,
    peopleCount,
    injuries: injuryQuote ? { value: injuryQuote, quote: injuryQuote } : null,
    resources:
      matchedResources.length > 0 && resourceQuote
        ? { value: matchedResources, quote: resourceQuote }
        : null,
    urgency,
    confidence: 0.45,
    reason: urgency
      ? `AI offline fallback: matched ${urgency.value.toLowerCase()} keyword "${urgency.quote}".`
      : "AI offline fallback: no high-severity keywords matched; queued for operator review.",
  };

  const verified = verifyQuotes(rawExtraction, maskedMessage);
  return {
    ...verified,
    promptVersion: "fallback.v1",
  };
}
