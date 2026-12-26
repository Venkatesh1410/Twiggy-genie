export const CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;

export const ALLERGENS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
] as const;

export const CUISINES = [
  "South Indian",
  "North Indian",
  "Chinese",
  "Biryani",
  "Street Food",
  "Desserts",
  "Healthy",
  "Seafood",
] as const;

export const EXAMPLE_PROMPT =
  "order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian";

export type City = (typeof CITIES)[number];
export type Diet = (typeof DIETS)[number];
export type Mood = "default" | "jain" | "night" | "dessert" | "spicy";
export type SceneId = "street" | "walking" | "table";

export type UserProfile = {
  id?: string;
  email?: string;
  name?: string;
  diet?: string;
  allergens?: string[];
  city?: string;
  budget?: number;
  address?: string;
};

export type Restaurant = {
  id: string;
  name: string;
  city?: string;
  cuisine?: string;
  rating?: number;
  is_open?: boolean;
  price_band?: number;
  eta?: number;
  description?: string;
};

export type Dish = {
  id: string;
  restaurant_id?: string;
  name: string;
  veg_type?: string;
  jain_friendly?: boolean;
  spice_level?: number;
  allergens?: string[];
  price?: number;
  prep_minutes?: number;
  rating?: number;
};

export type CartItem = {
  id: string;
  dish_id: string;
  name: string;
  quantity: number;
  price?: number;
  veg_type?: string;
  allergens?: string[];
  restaurant_id?: string;
  restaurant_name?: string;
};

export type CartState = {
  items: CartItem[];
  total?: number;
  eta?: number;
};

export type PreviewState = {
  confirmation_id: string;
  items: CartItem[];
  total?: number;
  eta?: number;
  restaurant_name?: string;
  high_value?: boolean;
  raw?: unknown;
};

export type OrderState = {
  id: string;
  status?: string;
  eta?: number;
  total?: number;
  items?: CartItem[];
  restaurant_name?: string;
  raw?: unknown;
};

export type ToolTrace = {
  id: string;
  name: string;
  args?: unknown;
  result?: unknown;
  status: "running" | "done" | "error";
};

export type ChatMessage = {
  id: string;
  role: "user" | "genie" | "system";
  text: string;
  traces?: ToolTrace[];
  model?: string;
  fallback?: boolean;
};

export type ApiErrorState = {
  path: string;
  message: string;
  status?: number;
};
