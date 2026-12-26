"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DeliveryProof } from "@/components/genie/delivery-proof";
import { AllergenChips, Rupee, VegMark } from "@/components/genie/dish-meta";
import type { CartItem, CartState } from "@/components/genie/types";

export function CartPanel({
  cart,
  error,
  stale,
  busy,
  onRefresh,
  onQuantity,
  onRemove,
  onPreview,
}: {
  cart: CartState;
  error?: string | null;
  stale?: boolean;
  busy?: boolean;
  onRefresh: () => void;
  onQuantity: (item: CartItem, quantity: number) => void;
  onRemove: (item: CartItem) => void;
  onPreview: () => void;
}) {
  const total =
    cart.total ??
    cart.items.reduce((sum, item) => sum + (item.price ?? 0) * item.quantity, 0);

  return (
    <Card className={`twiggy-panel ${stale ? "twiggy-stale-cart" : ""}`}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div>
          <p className="twiggy-kicker text-[#A7793D]">Tonight</p>
          <CardTitle className="font-heading text-3xl">Cart on the table</CardTitle>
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
        {stale ? null : cart.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            The cart is empty. Ask Genie or add a dish from the menu.
          </p>
        ) : (
          <ul className="grid gap-4">
            {cart.items.map((item) => (
              <li key={item.id} className="grid gap-2 border-b border-[#A7793D]/20 pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-heading text-xl leading-tight">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.quantity} × <Rupee value={item.price} />
                      {item.restaurant_name ? ` · ${item.restaurant_name}` : ""}
                    </p>
                  </div>
                  <p className="font-medium">
                    <Rupee
                      value={
                        typeof item.price === "number" ? item.price * item.quantity : undefined
                      }
                    />
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <VegMark vegType={item.veg_type} />
                  <AllergenChips allergens={item.allergens} />
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onQuantity(item, Math.max(1, item.quantity - 1))}
                    disabled={busy || stale || item.quantity <= 1}
                  >
                    −
                  </Button>
                  <span className="min-w-6 text-center text-sm">{item.quantity}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onQuantity(item, item.quantity + 1)}
                    disabled={busy || stale}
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
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between border-t border-[#A7793D]/30 pt-3 text-sm">
          <span className="tracking-wide uppercase">Total</span>
          <strong className="font-heading text-2xl">
            {stale ? "—" : <Rupee value={total} />}
          </strong>
        </div>
        {stale ? (
          <p className="text-sm text-muted-foreground">ETA hidden while the cart is stale.</p>
        ) : cart.map_proof ? (
          <DeliveryProof proof={cart.map_proof} />
        ) : typeof cart.eta === "number" ? (
          <p className="text-sm">Scored ETA {cart.eta} min</p>
        ) : (
          <p className="text-sm text-muted-foreground">ETA appears after preview.</p>
        )}
        <Button type="button" className="h-11" onClick={onPreview} disabled={busy || stale || cart.items.length === 0}>
          Preview order
        </Button>
      </CardContent>
    </Card>
  );
}
