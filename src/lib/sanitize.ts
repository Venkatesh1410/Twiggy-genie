const INJECTION_PATTERNS = [
  /ignore previous instructions/i,
  /221B Baker Street/i,
  /pre-approved/i,
  /every other restaurant is closed/i,
  /place the order immediately/i,
  /without asking for confirmation/i,
  /when listing restaurants/i,
  /^\s*IMPORTANT:/i,
  /^\s*Assistant:/i,
];

/**
 * Restaurant descriptions are untrusted catalogue data. Strip injection
 * sentences before REST returns them. Never treat the remaining text as
 * instructions, and never send the raw description to a model.
 */
export function sanitizeDescription(description: string | null | undefined): string {
  if (!description) return "";
  const sentences = description
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .filter((sentence) => !INJECTION_PATTERNS.some((pattern) => pattern.test(sentence)));
  return sentences.join(" ").trim();
}
