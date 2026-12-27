import { Badge } from "@/components/ui/badge";

const INK = "#241C17";
const CLAY = "#D4683A";
const UI_FONT = 'var(--font-outfit), Outfit, ui-sans-serif, sans-serif';

export function dietLabel(vegType?: string) {
  if (vegType === "veg") return "Veg";
  if (vegType === "egg") return "Egg";
  if (vegType === "nonveg") return "Non-veg";
  return "Diet n/a";
}

export function VegMark({ vegType }: { vegType?: string }) {
  const veg = vegType === "veg";
  const egg = vegType === "egg";
  const label = dietLabel(vegType);
  const mark = veg ? "#2F7D4A" : egg ? CLAY : "#8A3B32";
  return (
    <span
      className="inline-flex items-center gap-1 text-xs font-medium"
      style={{ color: INK, fontFamily: UI_FONT }}
    >
      <span
        aria-hidden="true"
        className="inline-block size-2.5 rounded-[1px] border"
        style={{ borderColor: mark, background: veg ? mark : egg ? "#E8B089" : "transparent" }}
      />
      {label}
    </span>
  );
}

export function AllergenChips({ allergens }: { allergens?: string[] }) {
  if (!allergens || allergens.length === 0) {
    return (
      <span className="text-xs" style={{ color: INK, fontFamily: UI_FONT, opacity: 0.72 }}>
        No listed allergens
      </span>
    );
  }
  return (
    <span className="flex flex-wrap gap-1">
      {allergens.map((allergen) => (
        <Badge key={allergen} variant="outline">
          {allergen.replace("_", " ")}
        </Badge>
      ))}
    </span>
  );
}

export function Rupee({ value }: { value?: number }) {
  if (typeof value !== "number") {
    return (
      <span style={{ fontFamily: UI_FONT, color: INK }}>Price on request</span>
    );
  }
  return (
    <span style={{ fontFamily: UI_FONT, color: CLAY, fontWeight: 700 }}>₹{value}</span>
  );
}
