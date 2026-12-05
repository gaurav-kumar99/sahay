import { z } from "zod";

export const LanguageSchema = z.enum(["hi", "bn", "en", "mixed", "unknown"]);
export type Language = z.infer<typeof LanguageSchema>;

export const UrgencyLevelSchema = z.enum(["Critical", "High", "Medium", "Low"]);
export type UrgencyLevel = z.infer<typeof UrgencyLevelSchema>;

export const QuotedStringSchema = z
  .object({
    value: z.string().min(1),
    quote: z.string().min(1),
  })
  .nullable();

export const QuotedNumberSchema = z
  .object({
    value: z.number().int().positive(),
    quote: z.string().min(1),
  })
  .nullable();

export const QuotedStringArraySchema = z
  .object({
    value: z.array(z.string().min(1)).min(1),
    quote: z.string().min(1),
  })
  .nullable();

export const QuotedUrgencySchema = z
  .object({
    value: UrgencyLevelSchema,
    quote: z.string().min(1),
  })
  .nullable();

export const ExtractionSchema = z.object({
  language: LanguageSchema,
  location: QuotedStringSchema,
  peopleCount: QuotedNumberSchema,
  injuries: QuotedStringSchema,
  resources: QuotedStringArraySchema,
  urgency: QuotedUrgencySchema,
  confidence: z.number().min(0).max(1),
  reason: z.string().min(1),
});

export type ExtractionResult = z.infer<typeof ExtractionSchema>;

export type VerificationStatus = "pending" | "confirmed" | "edited" | "rejected";

export interface SuggestedAction {
  teamOrResource: string;
  priorityOrder: number;
  reason: string;
  label: "Suggestion only";
}

export interface AuditResult {
  needsHumanVerification: boolean;
  reasons: string[];
}

export interface ConflictNote {
  field: string;
  values: string[];
  summary: string;
}

export interface SourceReport {
  id: string;
  maskedMessage: string;
  maskedPiiCount: number;
  extraction: ExtractionResult;
  nulledFields: string[];
  source: "gemini" | "fallback";
  promptVersion: string;
  createdAt: string;
}

export interface TriageItem {
  id: string;
  maskedMessage: string;
  maskedPiiCount: number;
  extraction: ExtractionResult;
  nulledFields: string[];
  priority: UrgencyLevel;
  priorityReason: string;
  lifeThreateningOverride: boolean;
  source: "gemini" | "fallback";
  promptVersion: string;
  status: VerificationStatus;
  createdAt: string;
  // Phase 2 fields
  reports: SourceReport[];
  conflicts: ConflictNote[];
  possibleDuplicateIds: string[];
  possibleDuplicateReason?: string;
  suggestedPlan: SuggestedAction[];
  audit: AuditResult;
  operatorEdited?: boolean;
  isSimulated?: boolean;
  verifiedPin?: { lat: number; lng: number };
}

export interface TriageApiResponse {
  items: TriageItem[];
  aiOffline: boolean;
  offlineReason?: string;
}

export interface LabelledExample {
  id: string;
  message: string;
  expected: {
    location: string | null;
    peopleCount: number | null;
    injuries: boolean;
    resources: string[];
    urgency: UrgencyLevel;
  };
}

export interface EvalFailedExample {
  id: string;
  message: string;
  expectedUrgency: UrgencyLevel;
  predictedUrgency: UrgencyLevel;
  mismatches: string[];
}

export interface EvalModeReport {
  mode: "gemini" | "fallback";
  date: string;
  model: string;
  promptVersion: string;
  sampleSize: number;
  fieldAccuracy: {
    location: number;
    peopleCount: number;
    injuries: number;
    resources: number;
  };
  urgencyAccuracy: number;
  criticalMissed: number;
  hallucinationRateBeforeCheck: number;
  hallucinationRateAfterCheck: number;
  failedExamples: EvalFailedExample[];
}

export interface EvalRunReport {
  fallback: EvalModeReport;
  gemini: EvalModeReport | null;
  geminiSkippedReason?: string;
}
