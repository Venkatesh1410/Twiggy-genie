"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DeliveryProof } from "@/components/genie/delivery-proof";
import { AllergenChips, Rupee, VegMark } from "@/components/genie/dish-meta";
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
  return (
    <Card className="twiggy-preview twiggy-panel bg-card">
      <CardHeader>
        <p className="twiggy-kicker">Confirm the table</p>
        <CardTitle className="font-heading text-3xl">Preview before the kitchen starts</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {preview.confirmation_id ? (
          <p className="text-sm">
            Confirmation <span className="font-mono">{preview.confirmation_id}</span>
          </p>
        ) : (
          <p className="text-sm">
            Confirm the high-value total, then preview again to receive a confirmation id.
          </p>
        )}
        {preview.restaurant_name ? (
          <p className="text-sm">{preview.restaurant_name}</p>
        ) : null}
        <ul className="grid gap-3">
          {preview.items.map((item) => (
            <li key={item.id} className="grid gap-1 border-b border-[#A7793D]/20 pb-2 text-sm">
              <div className="flex justify-between gap-2">
                <span className="font-heading text-xl leading-tight">
                  {item.quantity} × {item.name}
                </span>
                <Rupee value={item.price} />
              </div>
              <div className="flex flex-wrap gap-2">
                <VegMark vegType={item.veg_type} />
                <AllergenChips allergens={item.allergens} />
              </div>
            </li>
          ))}
        </ul>
        <p className="flex items-end justify-between gap-3 text-sm">
          <span>
            Total <strong className="font-heading text-2xl"><Rupee value={preview.total} /></strong>
          </span>
          {preview.map_proof ? (
            <span>Expected delivery {preview.map_proof.expected_delivery_minutes} min</span>
          ) : typeof preview.eta === "number" ? (
            <span>Scored ETA {preview.eta} min</span>
          ) : null}
        </p>
        <DeliveryProof proof={preview.map_proof} fallbackEta={preview.eta} />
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
          Press Yes, or type a plain yes in the next Genie message. “yes but make it two” edits the cart and does not place.
        </p>
      </CardContent>
    </Card>
  );
}
