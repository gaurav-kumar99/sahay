import { ExtractionResult, Language } from "@/lib/types";
import { verifyQuotes } from "./extractor";

const HINDI_ROMAN_TOKENS = [
  "bhai",
  "dadi",
  "chhat",
  "ghus",
  "lagi",
  "chot",
  "bachao",
  "madad",
  "pani",
  "paani",
  "khana",
  "log",
  "phase",
  "phanse",
  "phas",
  "ghayal",
  "aahat",
  "khoon",
  "behosh",
  "doob",
  "dub",
  "aag",
  "paas",
  "mein",
  "me",
  "hai",
  "hain",
  "jaldi",
  "bhejo",
];

const BENGALI_ROMAN_TOKENS = [
  "bachan",
  "sahajjo",
  "jol",
  "khabar",
  "lok",
  "atke",
  "ahoto",
  "aghat",
  "jokhom",
  "rokto",
  "dube",
  "agun",
  "kache",
  "ache",
  "taratari",
  "bonna",
  "chhade",
  "ghore",
  "dhuke",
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

const NON_LOCATION_WORDS = new Set([
  "ghar",
  "house",
  "home",
  "room",
  "kamre",
  "paani",
  "pani",
  "water",
  "jol",
  "bhai",
  "dadi",
  "chhat",
  "chhade",
  "flood",
  "danger",
  "pain",
  "trouble",
]);

function extractLocationFallback(text: string): { value: string; quote: string } | null {
  // 1. Preposition + place name (e.g. "near Sector 14 bridge", "at Ward 4")
  const prepMatch = text.match(
    /\b(?:near|at|ward|sector|sec|block|village|gram|bridge|school|hospital|station)\s+([A-Za-z0-9\u0900-\u09FF][A-Za-z0-9\u0900-\u09FF\s-]{1,35})/i
  );
  if (prepMatch && prepMatch[0]) {
    const quote = prepMatch[0].trim();
    return { value: quote, quote };
  }

  // 2. Place name followed by postposition (e.g. "Durgachak me", "Ramnagar ke paas")
  // Exclude non-place words like "ghar me"
  const postRegex =
    /([A-Za-z0-9\u0900-\u09FF]{2,25})\s+(?:ke\s+paas|mein|me|kache|para|ghat|bazar|nagar|ganj|pur)\b/gi;
  for (const m of text.matchAll(postRegex)) {
    const place = m[1]?.trim();
    if (place && !NON_LOCATION_WORDS.has(place.toLowerCase())) {
      return { value: place, quote: place };
    }
  }

  // 3. "in/from <Place>" avoiding "in flood" / "in water"
  const inMatch = text.match(
    /\b(?:in|from)\s+(?!flood\b|water\b|danger\b|pain\b|trouble\b)([A-Za-z0-9\u0900-\u09FF][A-Za-z0-9\u0900-\u09FF\s-]{1,35})/i
  );
  if (inMatch && inMatch[1]) {
    const val = inMatch[1].trim();
    return { value: val, quote: val };
  }

  return null;
}

const NEGATED_INJURY_PATTERNS = [
  /\b(?:koi\s+chot\s+nahi|chot\s+nahi|ghayal\s+nahi|kono\s+aghat\s+nei|ahoto\s+noy|no\s+injur(?:y|ies)|not\s+injured|nobody\s+hurt|no\s+one\s+hurt)\b/i,
  /कोई\s+चोट\s+नहीं|ঘায়েল\s+নয়|কোনও\s+আঘাত\s+নেই/,
];

const INJURY_PATTERNS = [
  /\b(?:unconscious|behosh|not\s+breathing|bleeding|khoon|rokto|fracture|broken|burn|burns|injured|ghayal|aahat|ahoto|aghat|chot|zakhmi|jakhmi|jokhom|hurt|critical|serious)\b/i,
  /चोट|घायल|बेहोश|खून|आहत|जख्मी|आहत|রক্ত|অজ্ঞান|আঘাত|জখম|ব্যথা/,
];

const STRANDED_PATTERNS = [
  /\b(?:trapped|stuck|stranded|chhat\s+pe|chhat\s+par|chhade|rooftop|roof|phas\s+gaye|phanse|phase|atke)\b/i,
  /फंसे|फंस|छत\s+पर|আটকে|ছাদে/,
];

const WATER_IN_HOME_PATTERNS = [
  /\b(?:paani\s+ghar\s+me|pani\s+ghar\s+me|ghar\s+me\s+paani|ghar\s+me\s+pani|paani\s+ghus|pani\s+ghus|water\s+entered|water\s+inside|flooded\s+house|ghore\s+jol|jol\s+dhuke)\b/i,
  /घर\s+में\s+पानी|पानी\s+घुस|ঘরে\s+জল|জল\s+ঢুকে/,
];

const RESOURCE_KEYWORDS: Array<{ label: string; pattern: RegExp }> = [
  { label: "boat", pattern: /\b(?:boats?|nauka|nao|nav)\b|नाव|নৌকা/i },
  { label: "ambulance", pattern: /\b(?:ambulance)\b|एम्बुलेंस|অ্যাম্বুলেন্স/i },
  {
    label: "medical",
    pattern: /\b(?:doctor|medic(?:ine|al)|first\s*aid|dawai|osudh|oxygen)\b|दवाई|डॉक्टर|ওষুধ|ডাক্তার/i,
  },
  {
    label: "rescue team",
    pattern: /\b(?:rescue|ndrf|sdrf|fire\s*brigade|stretcher)\b|बचाव|উদ্ধার/i,
  },
  { label: "water", pattern: /\b(?:drinking\s*water|pani\s+pine|pine\s+ka\s+paani|water\s+needed)\b/i },
  {
    label: "food",
    pattern: /\b(?:food|ration|khana|khabar|milk|doodh|dudh)\b|खाना|খাবার/i,
  },
  {
    label: "shelter",
    pattern: /\b(?:shelter|tent|tarpaulin|blanket|kambal)\b|तिरपाल|আশ্রয়/i,
  },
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
  const location = extractLocationFallback(maskedMessage);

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

  // Injuries extraction with negation guard ("koi chot nahi lagi" -> null)
  const isInjuryNegated = NEGATED_INJURY_PATTERNS.some((p) => p.test(maskedMessage));
  const injuryQuote = isInjuryNegated ? null : findFirstMatch(maskedMessage, INJURY_PATTERNS);

  // Stranded & water-in-home signals
  const strandedQuote = findFirstMatch(maskedMessage, STRANDED_PATTERNS);
  const waterInHomeQuote = findFirstMatch(maskedMessage, WATER_IN_HOME_PATTERNS);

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
    /\b(?:trapped|stuck|phanse|phas\s+gaye|phase|atke|drowning|doob|dub|dube|collapsed?|malbe|rubble|unconscious|behosh|not\s+breathing|bleeding|khoon|rokto|fire|aag|agun|sos|urgent|immediately|critical|dying)\b/i,
    /फंसे|डूब|बेहोश|आग|बचाओ|আটকে|ডুবে|আগুন|বাঁচান/,
  ]);
  const highQuote = findFirstMatch(maskedMessage, [
    /\b(?:injured|ghayal|aahat|ahoto|flood(?:ed|ing)?|water\s*rising|bonna|no\s+food|no\s+water|stranded|chhat\s+pe|chhade|pregnant|infant|elderly|help|bachao|madad|bachan|sahajjo|jaldi)\b/i,
    /बाढ़|मदद|বন্যা|সাহায্য/,
  ]);
  const mediumQuote = findFirstMatch(maskedMessage, [
    /\b(?:need|tarpaulin|shelter|ration|power\s*out|road\s*blocked|medicine|dawai|osudh)\b/i,
  ]);

  let urgency: ExtractionResult["urgency"] = null;
  if (strandedQuote && injuryQuote) {
    // Stranded + injury must be Critical
    urgency = { value: "Critical", quote: strandedQuote };
  } else if (criticalQuote) {
    urgency = { value: "Critical", quote: criticalQuote };
  } else if (highQuote || waterInHomeQuote || strandedQuote || injuryQuote) {
    const quote = highQuote ?? waterInHomeQuote ?? strandedQuote ?? injuryQuote!;
    urgency = { value: "High", quote };
  } else if (mediumQuote) {
    urgency = { value: "Medium", quote: mediumQuote };
  }

  const rawExtraction: ExtractionResult = {
    language,
    location,
    peopleCount,
    injuries: injuryQuote ? { value: injuryQuote, quote: injuryQuote } : null,
    resources:
      matchedResources.length > 0 && resourceQuote
        ? { value: matchedResources, quote: resourceQuote }
        : null,
    urgency,
    confidence: 0.45,
    reason: urgency
      ? `AI offline fallback: matched ${urgency.value.toLowerCase()} indicator "${urgency.quote}".`
      : "AI offline fallback: no severity keywords matched; queued at Medium for operator review.",
  };

  const verified = verifyQuotes(rawExtraction, maskedMessage);
  return {
    ...verified,
    promptVersion: "fallback.v1",
  };
}
