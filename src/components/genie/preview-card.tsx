"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DishCard } from "@/components/genie/delivery-proof";
import { Rupee } from "@/components/genie/dish-meta";
import type { PreviewState } from "@/components/genie/types";

export function PreviewCard({
  preview,
  busy,
  highValueConfirmed,
  onHighValueChange,
  onYes,
  onDismiss,
  onRepreview,
}: {
  preview: PreviewState;
  busy?: boolean;
  highValueConfirmed: boolean;
  onHighValueChange: (value: boolean) => void;
  onYes: () => void;
  onDismiss: () => void;
  onRepreview: () => void;
}) {
  const lookupFailed = Boolean(
    preview.map_proof &&
      (!preview.map_proof.road_lookup_available ||
        preview.map_proof.road_km == null ||
        preview.map_proof.road_minutes == null),
  );

  return (
    <Card className="twiggy-preview twiggy-panel bg-card">
      <CardHeader>
        <p className="twiggy-kicker">Checkout</p>
        <CardTitle className="text-3xl font-bold tracking-tight text-white">Preview before Yes</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {preview.confirmation_id ? (
          <p className="text-sm text-muted-foreground">
            Confirmation <span className="font-mono text-white">{preview.confirmation_id}</span>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Confirm the high-value total, then preview again to receive a confirmation id.
          </p>
        )}
        {preview.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            This preview has no dishes. Keep editing, fill the cart, and preview again.
          </p>
        ) : (
          <ul className="grid gap-3">
            {preview.items.map((item) => (
              <li key={item.id}>
                <DishCard
                  name={item.name}
                  restaurant={item.restaurant_name ?? preview.restaurant_name}
                  price={item.price}
                  quantity={item.quantity}
                  vegType={item.veg_type}
                  allergens={item.allergens}
                  proof={preview.map_proof}
                  fallbackEta={preview.eta}
                />
              </li>
            ))}
          </ul>
        )}
        <p className="flex items-end justify-between gap-3 text-sm">
          <span>
            Total{" "}
            <strong className="text-2xl font-bold tracking-tight text-white">
              <Rupee value={preview.total} />
            </strong>
          </span>
          {lookupFailed && preview.map_proof ? (
            <span>Scored ETA {preview.map_proof.scored_eta_minutes} min</span>
          ) : preview.map_proof ? (
            <span>Expected delivery {preview.map_proof.expected_delivery_minutes} min</span>
          ) : typeof preview.eta === "number" ? (
            <span>Scored ETA {preview.eta} min</span>
          ) : (
            <span>ETA is still being scored</span>
          )}
        </p>
        {lookupFailed ? (
          <p className="text-sm text-muted-foreground">
            The road lookup was unavailable. The dish card keeps the scored ETA. This is not live
            traffic.
          </p>
        ) : !preview.map_proof ? (
          <p className="text-sm text-muted-foreground">
            Map proof is not on this preview yet. The scored ETA stays until the pins and road lookup
            return.
          </p>
        ) : null}
        {preview.high_value ? (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={highValueConfirmed}
              onChange={(event) => onHighValueChange(event.target.checked)}
            />
            This order is ₹2,000 or more. I confirm the high-value total.
          </label>
        ) : null}
        <div className="grid gap-2">
          {preview.high_value && !preview.confirmation_id ? (
            <Button
              type="button"
              className="h-11"
              onClick={onRepreview}
              disabled={busy || !highValueConfirmed}
            >
              Preview again
            </Button>
          ) : (
            <Button
              type="button"
              className="twiggy-yes h-14 w-full"
              onClick={onYes}
              disabled={
                busy ||
                !preview.confirmation_id ||
                (preview.high_value && !highValueConfirmed)
              }
            >
              {busy ? "Placing…" : "Yes"}
            </Button>
          )}
          <Button type="button" variant="outline" className="h-11" onClick={onDismiss}>
            Keep editing
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Press Yes, or type a plain yes in the next Genie message. “yes but make it two” edits the
          cart and does not place.
        </p>
      </CardContent>
    </Card>
  );
}
