export type DishVisual =
  | { kind: "photo"; src: string; photo: string }
  | { kind: "fallback"; seed: string };

const SIZE_SUFFIX = /\s*\((?:Regular|Large|Special|Combo)\)\s*$/i;

const BASE_DISH_NAMES = [
  "Aloo Paratha",
  "Bhel Puri",
  "Butter Chicken",
  "Chettinad Chicken",
  "Chicken Kathi Roll",
  "Chilli Paneer",
  "Chocolate Brownie",
  "Chole Bhature",
  "Crab Masala",
  "Dabeli",
  "Dal Makhani",
  "Egg Biryani",
  "Egg Fried Rice",
  "Fish Fry",
  "Fruit Custard",
  "Grilled Chicken Bowl",
  "Gulab Jamun",
  "Hyderabadi Chicken Biryani",
  "Idli Sambar",
  "Jeera Rice",
  "Kadai Paneer",
  "Kung Pao Chicken",
  "Lemon Rice",
  "Masala Dosa",
  "Medu Vada",
  "Millet Khichdi",
  "Mutton Biryani",
  "Mysore Masala Dosa",
  "Paneer Biryani",
  "Paneer Butter Masala",
  "Paneer Tikka Salad",
  "Pani Puri",
  "Pav Bhaji",
  "Peanut Chikki",
  "Prawn Curry",
  "Quinoa Salad",
  "Rasmalai",
  "Rava Upma",
  "Rogan Josh",
  "Schezwan Fried Rice",
  "Sprouts Chaat",
  "Vada Pav",
  "Veg Dum Biryani",
  "Veg Hakka Noodles",
  "Veg Manchurian",
  "Veg Thali (Coastal)",
] as const;

export function baseDishName(name: string) {
  return name.replace(SIZE_SUFFIX, "").trim();
}

export function dishPhotoSlug(name: string) {
  return baseDishName(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function photoPathForSlug(slug: string) {
  return `/food/dishes/${slug}.jpg`;
}

export const PHOTO_BY_BASE_NAME: Record<string, string> = Object.fromEntries(
  BASE_DISH_NAMES.map((name) => [name, photoPathForSlug(dishPhotoSlug(name))]),
);

export function photoSrcForDish(name: string) {
  const base = baseDishName(name);
  const mapped = PHOTO_BY_BASE_NAME[base];
  if (mapped) return mapped;
  const slug = dishPhotoSlug(base);
  return slug ? photoPathForSlug(slug) : null;
}

export function visualForDish(input: { id?: string; name: string }): DishVisual {
  const src = photoSrcForDish(input.name);
  if (src) {
    return { kind: "photo", src, photo: src };
  }
  return { kind: "fallback", seed: (input.id && input.id.trim()) || input.name };
}
