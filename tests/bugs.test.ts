import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { extractWithFallback } from "@/lib/pipeline/fallback";
import { triageMessages } from "@/lib/pipeline/triage";
import { normalizeGeminiPayload, extractWithGemini } from "@/lib/pipeline/extractor";

const DURGACHAK_MSG =
  "bhai Durgachak me paani ghar me ghus gaya, 4 log chhat pe, dadi ko chot lagi, jaldi boat bhejo";

const mockGenerateContent = vi.fn();

vi.mock("@google/genai", () => {
  return {
    GoogleGenAI: class {
      models = {
        generateContent: mockGenerateContent,
      };
    },
    Type: {
      OBJECT: "OBJECT",
      STRING: "STRING",
      INTEGER: "INTEGER",
      NUMBER: "NUMBER",
      ARRAY: "ARRAY",
    },
  };
});

describe("Bug 1 & Bug 2 fixes", () => {
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    mockGenerateContent.mockReset();
  });

  afterEach(() => {
    if (originalKey !== undefined) process.env.GEMINI_API_KEY = originalKey;
    else delete process.env.GEMINI_API_KEY;
  });

  it("Bug 2 fallback: extracts Durgachak (without me), 4 people, chot injury, boat, and ranks Critical", async () => {
    delete process.env.GEMINI_API_KEY;

    const { extraction, nulledFields } = extractWithFallback(DURGACHAK_MSG);
    expect(extraction.location?.value).toBe("Durgachak");
    expect(extraction.peopleCount?.value).toBe(4);
    expect(extraction.injuries?.value).toBe("chot");
    expect(extraction.resources?.value).toContain("boat");
    expect(nulledFields).toEqual([]);

    const res = await triageMessages([DURGACHAK_MSG]);
    expect(res.aiOffline).toBe(true);
    expect(res.items[0].priority).toBe("Critical");
    expect(res.items[0].extraction.location?.value).toBe("Durgachak");
    expect(res.items[0].extraction.injuries?.value).toBe("chot");
  });

  it("Bug 2 negative case: 'koi chot nahi lagi' returns injuries null", () => {
    const { extraction } = extractWithFallback(
      "bhai Durgachak me sab theek hai, koi chot nahi lagi"
    );
    expect(extraction.location?.value).toBe("Durgachak");
    expect(extraction.injuries).toBeNull();
  });

  it("Bug 2 fallback default: no severity keywords uses at least Medium instead of Low", async () => {
    delete process.env.GEMINI_API_KEY;

    const res = await triageMessages(["Durgachak me bijli gayi hai"]);
    expect(res.items[0].priority).toBe("Medium");
  });

  it("Bug 1 Gemini mocked: normalizes harmless format differences and succeeds", async () => {
    process.env.GEMINI_API_KEY = "test-key-not-real";
    mockGenerateContent.mockResolvedValueOnce({
      text: JSON.stringify([
        {
          language: "hinglish",
          location: { value: "Durgachak", quote: "Durgachak" },
          peopleCount: { value: "4", quote: "4 log" },
          injuries: { value: "dadi ko chot lagi", quote: "dadi ko chot lagi" },
          resources: { value: "boat", quote: "boat" },
          urgency: { value: "Critical", quote: "jaldi boat bhejo" },
          confidence: 92,
          reason: "Flood water in house, 4 on roof, grandmother injured.",
        },
      ]),
    });

    const verified = await extractWithGemini(DURGACHAK_MSG);
    expect(verified.extraction.language).toBe("mixed");
    expect(verified.extraction.peopleCount?.value).toBe(4);
    expect(verified.extraction.resources?.value).toEqual(["boat"]);
    expect(verified.extraction.confidence).toBe(0.92);
    expect(verified.nulledFields).toEqual([]);
  });

  it("Bug 1 Gemini mocked: retries once on Zod failure, then falls back if still invalid and logs safe Zod issues", async () => {
    process.env.GEMINI_API_KEY = "test-secret-key-123";
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    // Both attempts return invalid schema (missing reason, wrong urgency)
    mockGenerateContent.mockResolvedValue({
      text: JSON.stringify({
        language: "hi",
        location: null,
        peopleCount: null,
        injuries: null,
        resources: null,
        urgency: { value: "SUPER_HIGH", quote: "jaldi" },
        confidence: 0.8,
      }),
    });

    const res = await triageMessages([DURGACHAK_MSG]);
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    expect(res.aiOffline).toBe(true);
    expect(res.items[0].priority).toBe("Critical");
    expect(res.items[0].extraction.location?.value).toBe("Durgachak");

    // Verify Zod issues were logged without API key or message text
    const logged = errorSpy.mock.calls.map((c) => c.join(" ")).join("\n");
    expect(logged).toContain("Zod validation failed");
    expect(logged).not.toContain("test-secret-key-123");
    expect(logged).not.toContain("Durgachak");

    errorSpy.mockRestore();
  });

  it("normalizeGeminiPayload does not invent values for empty quotes", () => {
    const normalized = normalizeGeminiPayload({
      language: "hi",
      location: { value: "Durgachak", quote: "" },
      peopleCount: null,
      injuries: null,
      resources: { value: [], quote: "boat" },
      urgency: null,
      confidence: 0.5,
      reason: "Test",
    }) as Record<string, unknown>;

    expect(normalized.location).toBeNull();
    expect(normalized.resources).toBeNull();
  });
});
