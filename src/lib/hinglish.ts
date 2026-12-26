export function looksHinglish(text: string): boolean {
  return /\b(kuch|meetha|ke andar|kar do|mujhe|chahiye|haan|nahi|theek hai)\b/i.test(text);
}

export function expandHinglish(text: string): string {
  let value = text;
  value = value.replace(/\bkuch meetha(?: khana)?(?: hai)?\b/gi, "dessert");
  value = value.replace(/\bmeetha\b/gi, "dessert");
  value = value.replace(/\b(\d+)\s*ke andar\b/gi, "under $1");
  value = value.replace(/\bke andar\s*(?:₹|rs\.?)?\s*(\d+)\b/gi, "under $1");
  value = value.replace(/\bdo kar do\b/gi, "make it two");
  value = value.replace(/\bmujhe\b/gi, "I want");
  value = value.replace(/\bchahiye\b/gi, "");
  value = value.replace(/\bkuch suggest karo\b/gi, "what do you recommend");
  return value.replace(/\s+/g, " ").trim();
}
