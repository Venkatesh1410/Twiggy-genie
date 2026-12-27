export const FOOD_PHOTOS = {
  dosa: "/food/dosa.jpg",
  biryani: "/food/biryani.jpg",
  curry: "/food/curry.jpg",
  street: "/food/street.jpg",
  table: "/food/table.jpg",
} as const;

export type FoodPhotoKey = keyof typeof FOOD_PHOTOS;

export type DishVisual =
  | { kind: "photo"; src: string; photo: FoodPhotoKey }
  | { kind: "plate"; seed: string; hue: number; tilt: number; rings: number };

const SIZE_SUFFIX = /\s*\((?:Regular|Large|Special|Combo)\)\s*$/i;

const PHOTO_BY_BASE_NAME: Record<string, FoodPhotoKey> = {
  "Mysore Masala Dosa": "dosa",
  "Masala Dosa": "dosa",
  "Paneer Butter Masala": "curry",
  "Veg Thali (Coastal)": "table",
};

export function baseDishName(name: string) {
  return name.replace(SIZE_SUFFIX, "").trim();
}

function hashSeed(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function photoKeyForName(name: string): FoodPhotoKey | null {
  const base = baseDishName(name);
  const mapped = PHOTO_BY_BASE_NAME[base];
  if (mapped) return mapped;
  if (/\bbiryani\b/i.test(base)) return "biryani";
  return null;
}

export function visualForDish(input: { id?: string; name: string }): DishVisual {
  const photo = photoKeyForName(input.name);
  if (photo) {
    return { kind: "photo", src: FOOD_PHOTOS[photo], photo };
  }
  const seed = (input.id && input.id.trim()) || input.name;
  const hash = hashSeed(seed);
  return {
    kind: "plate",
    seed,
    hue: hash % 360,
    tilt: (hash % 17) - 8,
    rings: 2 + (hash % 3),
  };
}
