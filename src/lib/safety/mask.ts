export interface MaskResult {
  maskedText: string;
  maskedCount: number;
}

// Digit classes: ASCII 0-9, Devanagari ०-९ (\u0966-\u096F), Bengali ০-৯ (\u09E6-\u09EF)
const ANY_DIGIT = "[0-9\\u0966-\\u096F\\u09E6-\\u09EF]";
const MOBILE_START = "[6-9\\u096C-\\u096F\\u09EC-\\u09EF]";

/**
 * Mask phone numbers and government/personal ID numbers (including Hindi/Devanagari
 * and Bengali digits) before sending text to Gemini or displaying it in the UI.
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
    new RegExp(
      `\\b(?:aadhaar|aadhar|uid|pan|voter\\s*id|epic|passport|id)\\s*(?:no\\.?|number|#|:|-)?\\s*[A-Z0-9\\u0966-\\u096F\\u09E6-\\u09EF-]{6,20}\\b`,
      "gi"
    ),
    "[ID_MASKED]"
  );

  // 2. PAN format (e.g., ABCDE1234F)
  replaceAndCount(/\b[A-Z]{5}\d{4}[A-Z]\b/g, "[ID_MASKED]");

  // 3. Aadhaar-like 12-digit numbers (ASCII, Hindi, or Bengali digits, grouped 4-4-4 or continuous)
  replaceAndCount(
    new RegExp(
      `(?<!${ANY_DIGIT})${ANY_DIGIT}{4}[\\s-]?${ANY_DIGIT}{4}[\\s-]?${ANY_DIGIT}{4}(?!${ANY_DIGIT})`,
      "g"
    ),
    "[ID_MASKED]"
  );

  // 4. Phone numbers with country code (+91) or 10-digit Indian mobiles (ASCII, Hindi, or Bengali digits)
  replaceAndCount(
    new RegExp(
      `(?<!${ANY_DIGIT})(?:\\+?91[\\s.-]?)?${MOBILE_START}${ANY_DIGIT}{4}[\\s.-]?${ANY_DIGIT}{5}(?!${ANY_DIGIT})`,
      "g"
    ),
    "[PHONE_MASKED]"
  );

  // 5. Landline / generic 10-11 digit phone numbers with separators or leading 0
  replaceAndCount(
    new RegExp(
      `(?<!${ANY_DIGIT})(?:0${ANY_DIGIT}{2,4}[\\s.-]?${ANY_DIGIT}{6,8}|${ANY_DIGIT}{3}[\\s.-]${ANY_DIGIT}{3}[\\s.-]${ANY_DIGIT}{4})(?!${ANY_DIGIT})`,
      "g"
    ),
    "[PHONE_MASKED]"
  );

  return { maskedText: text, maskedCount };
}
