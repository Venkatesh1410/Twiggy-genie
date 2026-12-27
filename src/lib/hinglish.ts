const HINGLISH_MARKERS =
  /\b(kuch|meetha|teekha|tikha|ke andar|kar do|karo|mujhe|chahiye|haan|han|nahi|theek hai|dikhao|dikha do|bina|mein|khana|jaldi|sasta)\b/i;

const HINGLISH_DETECT =
  /\b(kuch|meetha|teekha|tikha|ke andar|kar do|karo|mujhe|chahiye|haan|han|nahi|theek hai|dikhao|dikha do|bina|mein|khana|jain|peanuts?|delhi|cart dikhao|confirm karo)\b/i;

export function looksHinglish(text: string): boolean {
  return HINGLISH_DETECT.test(text);
}

export function wantsHinglishReply(text: string): boolean {
  return HINGLISH_MARKERS.test(text);
}

export function wantsPreviewConfirm(text: string): boolean {
  const raw = text.trim();
  if (/\b(?:order\s+)?confirm\s+karo\b/i.test(raw)) return true;
  const expanded = expandHinglish(raw);
  return /\bpreview (?:the |my |this )?order\b/i.test(expanded) && !/^(yes|haan|confirm)$/i.test(raw);
}

export function expandHinglish(text: string): string {
  let value = text.trim().replace(/\s+/g, " ");

  value = value.replace(/\bcart\s+dikhao\b/gi, "show my cart");
  value = value.replace(/\bcart\s+dikha(?:\s+do)?\b/gi, "show my cart");
  value = value.replace(/\b(?:order\s+)?confirm\s+karo\b/gi, "preview the order");
  value = value.replace(/\border\s+confirm\b/gi, "preview the order");

  value = value.replace(/\bkuch meetha(?: khana)?(?: hai)?\b/gi, "something sweet");
  value = value.replace(/\bmeetha(?: khana)?\b/gi, "something sweet");
  value = value.replace(/\bkuch teekha(?: khana)?\b/gi, "something spicy");
  value = value.replace(/\bkuch tikha(?: khana)?\b/gi, "something spicy");
  value = value.replace(/\bteekha\b/gi, "spicy");
  value = value.replace(/\btikha\b/gi, "spicy");

  value = value.replace(/\b(\d+)\s*(?:rs\.?|rupees?)?\s*ke andar\b/gi, "under $1");
  value = value.replace(/(?:₹|rs\.?)\s*(\d+)\s*ke andar\b/gi, "under $1");
  value = value.replace(/\bke andar\s*(?:₹|rs\.?)?\s*(\d+)\b/gi, "under $1");

  value = value.replace(/\bjain khana\b/gi, "Jain food");
  value = value.replace(/\bjain khaana\b/gi, "Jain food");
  value = value.replace(/\bbina peanuts?\b/gi, "no peanut");
  value = value.replace(/\bpeanuts?\s+ke bina\b/gi, "no peanut");
  value = value.replace(/\bpeanuts?\s+nahi\b/gi, "no peanut");

  value = value.replace(
    /\b(bengaluru|bangalore|mumbai|delhi|hyderabad|chennai|pune)\s+mein\b/gi,
    "in $1",
  );
  value = value.replace(/\bmein\s+(bengaluru|bangalore|mumbai|delhi|hyderabad|chennai|pune)\b/gi, "in $1");

  value = value.replace(/\bdo kar do\b/gi, "make it two");
  value = value.replace(/\bmujhe\b/gi, "I want");
  value = value.replace(/\bchahiye\b/gi, "");
  value = value.replace(/\bkuch suggest karo\b/gi, "what do you recommend");
  value = value.replace(/\bkhana\b/gi, "food");
  value = value.replace(/\bbina\b/gi, "without");

  return value.replace(/\s+/g, " ").trim();
}

export function hinglishReply(text: string): string {
  let value = text.trim();
  if (!value) return value;

  const replacements: Array<[RegExp, string]> = [
    [
      /Delhi and non-veg are different from your saved profile\. I left the cart as it is\. You can update the profile here\./gi,
      "Delhi aur non-veg saved profile se alag hain. Cart as-is hai. Profile yahan update kar sakte ho.",
    ],
    [
      /([A-Za-z0-9, ₹]+?) (is|are) different from your saved profile\. I left the cart as it is\. You can update the profile here\./gi,
      "$1 saved profile se alag hai. Cart as-is hai. Profile yahan update kar sakte ho.",
    ],
    [
      /Your saved city is ([A-Za-z]+)\. Do you want me to look in ([A-Za-z]+)\?/gi,
      "Saved city $1 hai. $2 mein dekhun?",
    ],
    [
      /Are you sure you want to update your profile to ([A-Za-z]+)\?/gi,
      "Profile $1 karna hai? Confirm karo.",
    ],
    [
      /I could not find a safe dish that matches your diet, allergens, and city\. Try another dish or a higher budget\?/gi,
      "Diet, allergens, aur city ke hisaab se safe dish nahi mili. Doosri dish ya higher budget try karein?",
    ],
    [
      /I could not find a safe dish[^.?!]*[.?!]?/gi,
      "Safe dish nahi mili. Kuch aur try karein?",
    ],
    [/The cart is empty\. What should I order\?/gi, "Cart khaali hai. Kya order karun?"],
    [/The cart is empty\. Tell me the dish, budget, and anything you cannot eat\./gi, "Cart khaali hai. Dish aur budget batao?"],
    [/Reply yes to place the order\./gi, "Place karne ke liye haan bolo."],
    [/Reply yes to place\./gi, "Place karne ke liye haan bolo."],
    [/Reply yes if you want me to keep this total\?/gi, "Yeh total rakhna hai to haan bolo?"],
    [
      /The cart total is ₹(\d+), which is above ₹2000\. Reply yes if you want me to keep this total, or tell me what to change\?/gi,
      "Cart total ₹$1 hai, ₹2000 se upar. Yeh total rakhna hai to haan bolo?",
    ],
    [
      /which is above ₹2000\. Reply yes if you want me to keep this total\?/gi,
      "₹2000 se upar hai. Yeh total rakhna hai to haan bolo?",
    ],
    [/Order ([a-z0-9_]+) is placed\./gi, "Order $1 is placed. Place ho gaya."],
    [/I could not place the order:/gi, "Order place nahi ho paya:"],
    [/Which dish, cuisine, budget, spice level, or delivery time should I use\?/gi, "Kaunsi dish, cuisine, budget, spice, ya time chahiye?"],
    [/Which dish or cuisine should I look for, and do you have a budget\?/gi, "Kaunsi dish ya cuisine dekhun, aur budget kya hai?"],
    [/That's outside food and this order\. I can help you pick a dish, check the cart, or finish checkout if you want\./gi, "Yeh food aur order se bahar hai. Dish, cart, ya checkout mein madad kar sakta hoon."],
    [/Proof is on the dish card\./gi, "Proof dish card par hai."],
    [/scored ETA/gi, "ETA"],
  ];

  for (const [pattern, replacement] of replacements) {
    value = value.replace(pattern, replacement);
  }

  value = value.replace(/\s+/g, " ").trim();
  if (value.length > 180 && !value.includes("?")) {
    const sentences = value.split(/(?<=[.!?])\s+/).filter(Boolean);
    value = sentences.slice(0, 2).join(" ");
  }
  return value;
}
