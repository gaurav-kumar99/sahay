export interface MaskResult {
  maskedText: string;
  maskedCount: number;
}

/**
 * Mask phone numbers and government/personal ID numbers before sending text
 * to Gemini or displaying it in the UI.
 *
 * Careful not to mask small counts ("12 log", "50 people") or ward numbers.
 */
export function maskSensitiveInfo(input: string): MaskResult {
  let maskedCount = 0;
  let text = input;

  const replaceAndCount = (pattern: RegExp, token: string) => {
    text = text.replace(pattern, () => {
      maskedCount += 1;
      return token;
    });
  };

  // 1. Explicit ID labels (Aadhaar, PAN, Voter ID, Passport, ID #...)
  replaceAndCount(
    /\b(?:aadhaar|aadhar|uid|pan|voter\s*id|epic|passport|id)\s*(?:no\.?|number|#|:|-)?\s*[A-Z0-9-]{6,20}\b/gi,
    "[ID_MASKED]"
  );

  // 2. PAN format (e.g., ABCDE1234F)
  replaceAndCount(/\b[A-Z]{5}\d{4}[A-Z]\b/g, "[ID_MASKED]");

  // 3. Aadhaar-like 12-digit numbers (grouped 4-4-4 or continuous 12 digits)
  replaceAndCount(/(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/g, "[ID_MASKED]");

  // 4. Phone numbers with country code (+91, 0091, etc.) or 10-digit Indian mobiles (6-9 start)
  replaceAndCount(
    /(?<!\d)(?:\+?91[\s.-]?)?[6-9]\d{4}[\s.-]?\d{5}(?!\d)/g,
    "[PHONE_MASKED]"
  );

  // 5. Landline / generic 10-11 digit phone numbers with separators or leading 0
  replaceAndCount(
    /(?<!\d)(?:0\d{2,4}[\s.-]?\d{6,8}|\d{3}[\s.-]\d{3}[\s.-]\d{4})(?!\d)/g,
    "[PHONE_MASKED]"
  );

  return { maskedText: text, maskedCount };
}
