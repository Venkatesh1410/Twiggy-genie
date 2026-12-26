export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type VegType = "veg" | "egg" | "nonveg";
export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export const DIETS: Diet[] = ["veg", "jain", "eggetarian", "nonveg"];

export const LIFECYCLE: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export type UserProfile = {
  id: string;
  email: string | null;
  name: string | null;
  address: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  diet: Diet;
  allergens: string[];
  budget: number | null;
};

export type Restaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
};

export type Dish = {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
};

export type CartItemView = {
  dish_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  veg_type: VegType;
  jain_friendly: boolean;
  allergens: string[];
  spice_level: number;
  prep_minutes: number;
};

export type MapPin = { lat: number; lng: number };

export type MapProof = {
  restaurant_id: string;
  restaurant_pin: MapPin;
  user_pin: MapPin;
  road_km: number | null;
  road_minutes: number | null;
  prep_minutes: number;
  scored_eta_minutes: number;
  expected_delivery_minutes: number;
  osm_proof_url: string | null;
  road_lookup_available: boolean;
  road_source: string;
};

export type CartView = {
  restaurant_id: string | null;
  restaurant_name: string | null;
  items: CartItemView[];
  item_count: number;
  subtotal: number;
  total: number;
  eta_minutes: number | null;
  map_proof: MapProof | null;
};

export type OrderItemView = {
  dish_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  veg_type: string | null;
  allergens: string[];
};

export type OrderView = {
  id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name: string | null;
  status: OrderStatus;
  items: OrderItemView[];
  total: number;
  eta_minutes: number;
  address: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  placed_at: string;
  cancelled_at: string | null;
  map_proof: MapProof | null;
};
