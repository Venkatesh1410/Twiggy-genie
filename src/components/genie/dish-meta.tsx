import { Badge } from "@/components/ui/badge";

const IVORY = "#F4EFE6";
const STONE = "#C9B8A6";
const AMBER = "#E8A15A";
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
  const mark = veg ? "#7DCEA0" : egg ? AMBER : "#E08A78";
  return (
    <span
      className="inline-flex items-center gap-1.5"
      style={{
        color: "inherit",
        fontFamily: UI_FONT,
        fontSize: "0.92rem",
        fontWeight: 600,
        lineHeight: 1.2,
      }}
    >
      <span
        aria-hidden="true"
        className="inline-block size-2.5 rounded-[2px] border"
        style={{
          borderColor: mark,
          background: veg ? mark : egg ? "#E8B089" : "transparent",
        }}
      />
      {label}
    </span>
  );
}

export function AllergenChips({ allergens }: { allergens?: string[] }) {
  if (!allergens || allergens.length === 0) {
    return (
      <span
        style={{
          color: STONE,
          fontFamily: UI_FONT,
          fontSize: "0.92rem",
          fontWeight: 500,
        }}
      >
        No listed allergens
      </span>
    );
  }
  return (
    <span className="flex flex-wrap gap-1.5">
      {allergens.map((allergen) => (
        <Badge
          key={allergen}
          variant="outline"
          style={{
            fontFamily: UI_FONT,
            fontSize: "0.88rem",
            color: IVORY,
            borderColor: "rgb(232 161 90 / 38%)",
            background: "rgb(22 19 17 / 45%)",
          }}
        >
          {allergen.replace("_", " ")}
        </Badge>
      ))}
    </span>
  );
}

export function Rupee({ value }: { value?: number }) {
  if (typeof value !== "number") {
    return (
      <span style={{ fontFamily: UI_FONT, color: "inherit", fontWeight: 600 }}>
        Price on request
      </span>
    );
  }
  return (
    <span style={{ fontFamily: UI_FONT, color: AMBER, fontWeight: 700, fontSize: "1.02rem" }}>
      ₹{value}
    </span>
  );
}
