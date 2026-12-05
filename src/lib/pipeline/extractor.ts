import { GoogleGenAI, Type, Schema } from "@google/genai";
import { ExtractionResult, ExtractionSchema } from "@/lib/types";
import {
  PROMPT_VERSION,
  EXTRACT_SYSTEM_INSTRUCTION,
  buildExtractUserPrompt,
} from "@prompts/extract.v1";

export interface VerifiedExtraction {
  extraction: ExtractionResult;
  rawExtraction?: ExtractionResult;
  nulledFields: string[];
  promptVersion: string;
}

const GEMINI_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    language: {
      type: Type.STRING,
      enum: ["hi", "bn", "en", "mixed", "unknown"],
    },
    location: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        value: { type: Type.STRING },
        quote: { type: Type.STRING },
      },
      required: ["value", "quote"],
    },
    peopleCount: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        value: { type: Type.INTEGER },
        quote: { type: Type.STRING },
      },
      required: ["value", "quote"],
    },
    injuries: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        value: { type: Type.STRING },
        quote: { type: Type.STRING },
      },
      required: ["value", "quote"],
    },
    resources: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        value: { type: Type.ARRAY, items: { type: Type.STRING } },
        quote: { type: Type.STRING },
      },
      required: ["value", "quote"],
    },
    urgency: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        value: {
          type: Type.STRING,
          enum: ["Critical", "High", "Medium", "Low"],
        },
        quote: { type: Type.STRING },
      },
      required: ["value", "quote"],
    },
    confidence: { type: Type.NUMBER },
    reason: { type: Type.STRING },
  },
  required: [
    "language",
    "location",
    "peopleCount",
    "injuries",
    "resources",
    "urgency",
    "confidence",
    "reason",
  ],
};

/**
 * Verify that every non-null extracted fact has an exact verbatim quote
 * present in `sourceMessage`. Any field whose quote is not found is nulled.
 */
export function verifyQuotes(
  extraction: ExtractionResult,
  sourceMessage: string
): { extraction: ExtractionResult; nulledFields: string[] } {
  const nulledFields: string[] = [];
  const verified: ExtractionResult = { ...extraction };

  const checkQuote = <
    K extends "location" | "peopleCount" | "injuries" | "resources" | "urgency",
  >(
    field: K
  ) => {
    const entry = verified[field];
    if (entry !== null) {
      if (!entry.quote || !sourceMessage.includes(entry.quote)) {
        verified[field] = null;
        nulledFields.push(field);
      }
    }
  };

  checkQuote("location");
  checkQuote("peopleCount");
  checkQuote("injuries");
  checkQuote("resources");
  checkQuote("urgency");

  return { extraction: verified, nulledFields };
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

const LANGUAGE_ALIAS_MAP: Record<string, ExtractionResult["language"]> = {
  hi: "hi",
  hindi: "hi",
  bn: "bn",
  bengali: "bn",
  bangla: "bn",
  en: "en",
  english: "en",
  mixed: "mixed",
  hinglish: "mixed",
  banglish: "mixed",
  unknown: "unknown",
};

/**
 * Normalize harmless format differences from LLM JSON without inventing values
 * or loosening schema / quote checks.
 */
export function normalizeGeminiPayload(raw: unknown): unknown {
  const unwrapped = Array.isArray(raw) && raw.length === 1 ? raw[0] : raw;
  if (!unwrapped || typeof unwrapped !== "object") return unwrapped;

  const obj = { ...(unwrapped as Record<string, unknown>) };

  if (typeof obj.language === "string") {
    const key = obj.language.trim().toLowerCase();
    if (key in LANGUAGE_ALIAS_MAP) {
      obj.language = LANGUAGE_ALIAS_MAP[key];
    }
  }

  if (typeof obj.confidence === "number" && obj.confidence > 1 && obj.confidence <= 100) {
    obj.confidence = Number((obj.confidence / 100).toFixed(4));
  }

  const normalizeQuotedStringField = (field: string) => {
    const val = obj[field];
    if (!val || typeof val !== "object") return;
    const rec = val as Record<string, unknown>;
    const v = typeof rec.value === "string" ? rec.value.trim() : "";
    const q = typeof rec.quote === "string" ? rec.quote.trim() : "";
    obj[field] = v && q ? { value: v, quote: q } : null;
  };

  normalizeQuotedStringField("location");
  normalizeQuotedStringField("injuries");
  normalizeQuotedStringField("urgency");

  if (obj.peopleCount && typeof obj.peopleCount === "object") {
    const rec = obj.peopleCount as Record<string, unknown>;
    const q = typeof rec.quote === "string" ? rec.quote.trim() : "";
    let n = rec.value;
    if (typeof n === "string" && /^\d+$/.test(n.trim())) {
      n = Number.parseInt(n.trim(), 10);
    }
    obj.peopleCount =
      typeof n === "number" && Number.isInteger(n) && n > 0 && q
        ? { value: n, quote: q }
        : null;
  }

  if (obj.resources && typeof obj.resources === "object") {
    const rec = obj.resources as Record<string, unknown>;
    const q = typeof rec.quote === "string" ? rec.quote.trim() : "";
    let arr: string[] = [];
    if (Array.isArray(rec.value)) {
      arr = rec.value
        .filter((item): item is string => typeof item === "string")
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (typeof rec.value === "string" && rec.value.trim()) {
      arr = [rec.value.trim()];
    }
    obj.resources = arr.length > 0 && q ? { value: arr, quote: q } : null;
  }

  if (typeof obj.reason === "string") {
    obj.reason = obj.reason.trim();
  }

  return obj;
}

export async function extractWithGemini(
  maskedMessage: string
): Promise<VerifiedExtraction> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const ai = new GoogleGenAI({ apiKey });

  const maxAttempts = 2;
  let lastErrorMessage = "Gemini extraction failed.";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await ai.models.generateContent({
      model,
      contents: buildExtractUserPrompt(maskedMessage),
      config: {
        systemInstruction: EXTRACT_SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: GEMINI_RESPONSE_SCHEMA,
        temperature: 0.1,
      },
    });

    const rawText = response.text;
    if (!rawText) {
      lastErrorMessage = "Empty response from Gemini.";
      console.error(`[Sahay Extractor] Attempt ${attempt}: ${lastErrorMessage}`);
      continue;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(stripMarkdownFences(rawText));
    } catch {
      lastErrorMessage = "Gemini returned invalid JSON.";
      console.error(`[Sahay Extractor] Attempt ${attempt}: ${lastErrorMessage}`);
      continue;
    }

    const normalized = normalizeGeminiPayload(parsedJson);
    const parsed = ExtractionSchema.safeParse(normalized);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => ({
        path: i.path.join(".") || "(root)",
        message: i.message,
      }));
      console.error(
        `[Sahay Extractor] Attempt ${attempt} Zod validation failed:`,
        JSON.stringify(issues)
      );
      lastErrorMessage = "Gemini JSON failed Zod schema validation.";
      continue;
    }

    const { extraction, nulledFields } = verifyQuotes(parsed.data, maskedMessage);
    return {
      extraction,
      rawExtraction: parsed.data,
      nulledFields,
      promptVersion: PROMPT_VERSION,
    };
  }

  throw new Error(lastErrorMessage);
}
