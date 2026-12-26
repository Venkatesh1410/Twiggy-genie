import { Badge } from "@/components/ui/badge";

export function VegMark({ vegType }: { vegType?: string }) {
  const veg = vegType === "veg";
  const egg = vegType === "egg";
  const label = veg ? "Veg" : egg ? "Egg" : vegType === "nonveg" ? "Non-veg" : "Diet n/a";
  const color = veg ? "#A7793D" : egg ? "#A7793D" : "#191815";
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground">
      <span
        aria-hidden="true"
        className="inline-block size-2.5 rounded-[1px] border"
        style={{ borderColor: color, background: veg ? color : egg ? "#D0AD74" : "transparent" }}
      />
      {label}
    </span>
  );
}

export function AllergenChips({ allergens }: { allergens?: string[] }) {
  if (!allergens || allergens.length === 0) {
    return <span className="text-xs text-muted-foreground">No listed allergens</span>;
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
  if (typeof value !== "number") return <span>Price on request</span>;
  return <span>₹{value}</span>;
}
