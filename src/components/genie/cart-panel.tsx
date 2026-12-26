"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DishCard } from "@/components/genie/delivery-proof";
import { Rupee } from "@/components/genie/dish-meta";
import type { CartItem, CartState } from "@/components/genie/types";

export function CartPanel({
  cart,
  error,
  stale,
  loading,
  busy,
  refused,
  onRefresh,
  onQuantity,
  onRemove,
  onPreview,
}: {
  cart: CartState;
  error?: string | null;
  stale?: boolean;
  loading?: boolean;
  busy?: boolean;
  refused?: boolean;
  onRefresh: () => void;
  onQuantity: (item: CartItem, quantity: number) => void;
  onRemove: (item: CartItem) => void;
  onPreview: () => void;
}) {
  const total =
    cart.total ??
    cart.items.reduce((sum, item) => sum + (item.price ?? 0) * item.quantity, 0);
  const lookupFailed = Boolean(
    cart.map_proof &&
      (!cart.map_proof.road_lookup_available ||
        cart.map_proof.road_km == null ||
        cart.map_proof.road_minutes == null),
  );

  return (
    <Card className={`twiggy-panel ${stale ? "twiggy-stale-cart" : ""}`}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div>
          <p className="twiggy-kicker">Cart</p>
          <CardTitle className="text-3xl font-bold tracking-tight text-white">Your order</CardTitle>
          <p className="text-sm text-[#C8C8C8]">Quantities, dish cards, and the total stay on this ticket.</p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onRefresh}>
          Refresh
        </Button>
      </CardHeader>
      <CardContent className="grid gap-4">
        {error ? (
          <div className="twiggy-alert grid gap-2 px-3 py-2 text-sm" role="alert">
            <p>{error} This cart is not current. Retry to load it again.</p>
            <Button type="button" variant="outline" className="h-10" onClick={onRefresh}>
              Retry
            </Button>
          </div>
        ) : null}
        {stale ? (
          <p className="twiggy-alert px-3 py-2 text-sm" role="status">
            Stale cart. These items are hidden until Retry succeeds.
          </p>
        ) : null}
        {loading && !stale && cart.items.length === 0 && !error ? (
          <p className="text-sm" role="status">
            Loading the cart…
          </p>
        ) : stale ? null : cart.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {refused
              ? "Genie refused this request. The cart stayed empty. Ask for a dish that fits the saved profile, or update the profile."
              : "The cart is empty. Ask Genie for dinner, or add a dish from the menu. Preview stays closed until a dish is in the cart."}
          </p>
        ) : (
          <ul className="grid gap-4">
            {cart.items.map((item) => (
              <li key={item.id}>
                <DishCard
                  name={item.name}
                  restaurant={item.restaurant_name}
                  price={item.price}
                  quantity={item.quantity}
                  vegType={item.veg_type}
                  allergens={item.allergens}
                  proof={cart.map_proof}
                  fallbackEta={cart.eta}
                >
                  <div className="twiggy-stepper">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onQuantity(item, Math.max(1, item.quantity - 1))}
                      disabled={busy || stale || item.quantity <= 1}
                      aria-label={`Decrease ${item.name}`}
                    >
                      −
                    </Button>
                    <span className="min-w-8 text-center text-sm font-semibold">{item.quantity}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onQuantity(item, item.quantity + 1)}
                      disabled={busy || stale}
                      aria-label={`Increase ${item.name}`}
                    >
                      +
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => onRemove(item)}
                      disabled={busy || stale}
                    >
                      Remove
                    </Button>
                  </div>
                </DishCard>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between border-t border-[#E0B15A]/25 pt-3 text-sm">
          <span className="font-semibold uppercase tracking-wide text-muted-foreground">Total</span>
          <strong className="text-2xl font-bold tracking-tight text-white">
            {stale ? "—" : <Rupee value={total} />}
          </strong>
        </div>
        {stale ? (
          <p className="text-sm text-muted-foreground">
            Dish cards and map proof stay hidden while the cart is stale. Retry to load them again.
          </p>
        ) : loading && cart.items.length === 0 ? (
          <p className="text-sm" role="status">
            Dish cards load with the cart.
          </p>
        ) : cart.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">A dish card appears after a dish is added.</p>
        ) : lookupFailed ? (
          <p className="text-sm text-muted-foreground">
            The road lookup was unavailable. The dish card keeps the scored ETA
            {typeof cart.map_proof?.scored_eta_minutes === "number"
              ? ` of ${cart.map_proof.scored_eta_minutes} min`
              : typeof cart.eta === "number"
                ? ` of ${cart.eta} min`
                : ""}
            .
          </p>
        ) : cart.map_proof ? (
          <p className="text-sm text-muted-foreground">
            Expected delivery {cart.map_proof.expected_delivery_minutes} min. Kitchen time, road, and
            OpenStreetMap proof sit on the dish card.
          </p>
        ) : typeof cart.eta === "number" ? (
          <p className="text-sm text-muted-foreground">
            Scored ETA {cart.eta} min. Map proof is not on this ticket yet.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">ETA is still being scored for this cart.</p>
        )}
        <Button
          type="button"
          className="h-12"
          onClick={onPreview}
          disabled={busy || stale || loading || cart.items.length === 0}
        >
          {busy ? "Preparing preview…" : "Preview order"}
        </Button>
      </CardContent>
    </Card>
  );
}
