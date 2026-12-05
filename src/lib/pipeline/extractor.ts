import { GoogleGenAI } from "@google/genai";
import { ExtractionResult, ExtractionSchema } from "@/lib/types";
import {
  PROMPT_VERSION,
  EXTRACT_SYSTEM_INSTRUCTION,
  buildExtractUserPrompt,
} from "@prompts/extract.v1";

export interface VerifiedExtraction {
  extraction: ExtractionResult;
  nulledFields: string[];
  promptVersion: string;
}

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

  const checkQuote = <K extends "location" | "peopleCount" | "injuries" | "resources" | "urgency">(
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

export async function extractWithGemini(
  maskedMessage: string
): Promise<VerifiedExtraction> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model,
    contents: buildExtractUserPrompt(maskedMessage),
    config: {
      systemInstruction: EXTRACT_SYSTEM_INSTRUCTION,
      responseMimeType: "application/json",
      temperature: 0.1,
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error("Empty response from Gemini.");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripMarkdownFences(rawText));
  } catch {
    throw new Error("Gemini returned invalid JSON.");
  }

  const parsed = ExtractionSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new Error("Gemini JSON failed Zod schema validation.");
  }

  const { extraction, nulledFields } = verifyQuotes(parsed.data, maskedMessage);
  return {
    extraction,
    nulledFields,
    promptVersion: PROMPT_VERSION,
  };
}
