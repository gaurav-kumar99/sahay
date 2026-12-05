import { z } from "zod";

export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_BULK_MESSAGES = 50;

export const TriageRequestSchema = z.object({
  messages: z
    .array(
      z
        .string()
        .trim()
        .min(1, "Message cannot be empty.")
        .max(MAX_MESSAGE_LENGTH, `Message exceeds ${MAX_MESSAGE_LENGTH} characters.`)
    )
    .min(1, "Provide at least one message.")
    .max(MAX_BULK_MESSAGES, `At most ${MAX_BULK_MESSAGES} messages per request.`),
  forceFallback: z.boolean().optional(),
});

/**
 * Strip ASCII control characters (except newline, carriage return, tab)
 * so untrusted input cannot inject terminal or invisible control sequences.
 */
export function sanitizeControlChars(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ");
}
