"use client";

import { Rupee } from "@/components/genie/dish-meta";
import {
  DeliveryProof,
  DishPhoto,
  TicketFacts,
  TicketStyles,
  allergenLabel,
  dietLabel,
} from "@/components/genie/delivery-proof";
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
  const quantity = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const empty = cart.items.length === 0;
  const showItems = !stale && !empty;

  return (
    <section className="twiggy-ticket twiggy-panel">
      <TicketStyles />
      <div className="twiggy-ticket-head">
        <h2>Cart</h2>
        <button type="button" className="twiggy-btn-ghost" onClick={onRefresh}>
          Refresh
        </button>
      </div>

      {error ? (
        <div className="twiggy-ticket-alert" role="alert">
          <p style={{ margin: 0 }}>{error}</p>
          <button type="button" className="twiggy-btn-primary" onClick={onRefresh}>
            Retry
          </button>
        </div>
      ) : null}

      {stale ? (
        <p className="twiggy-ticket-card" role="status" style={{ margin: 0 }}>
          Cart is out of date.
        </p>
      ) : null}

      {loading && empty && !error && !stale ? (
        <p role="status" style={{ margin: 0 }}>
          Loading cart…
        </p>
      ) : stale ? null : empty ? (
        <div className="twiggy-ticket-card">
          <p className="dish-name" style={{ margin: 0, fontSize: "1.25rem" }}>
            The cart is empty
          </p>
          {refused ? (
            <p className="twiggy-ticket-muted" style={{ margin: 0 }}>
              This request was refused.
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <ul className="twiggy-ticket-list">
            {cart.items.map((item) => {
              const diet = dietLabel(item.veg_type);
              const lineTotal =
                typeof item.price === "number" ? item.price * item.quantity : item.price;
              return (
                <li key={item.id} className="twiggy-ticket-card">
                  <div className="twiggy-ticket-row">
                    <DishPhoto name={item.name} size="md" />
                    <div className="twiggy-ticket-stack">
                      <div className="twiggy-ticket-split">
                        <div>
                          <p className="dish-name" style={{ margin: 0, fontSize: "1.25rem", lineHeight: 1.2 }}>
                            {item.name}
                          </p>
                          {item.restaurant_name?.trim() ? (
                            <p className="twiggy-ticket-muted" style={{ margin: "0.25rem 0 0" }}>
                              {item.restaurant_name}
                            </p>
                          ) : null}
                        </div>
                        <p className="twiggy-ticket-price">
                          <Rupee value={lineTotal} />
                        </p>
                      </div>
                      <p style={{ margin: 0 }}>
                        Quantity {item.quantity}
                        {typeof item.price === "number" ? (
                          <>
                            {" · "}
                            <Rupee value={item.price} /> each
                          </>
                        ) : null}
                      </p>
                      <p className="twiggy-ticket-muted" style={{ margin: 0 }}>
                        {[diet, allergenLabel(item.allergens)].filter(Boolean).join(" · ")}
                      </p>
                      <div className="twiggy-ticket-actions">
                        <button
                          type="button"
                          className="twiggy-btn-icon"
                          onClick={() => onQuantity(item, Math.max(1, item.quantity - 1))}
                          disabled={busy || stale || item.quantity <= 1}
                          aria-label={`Decrease ${item.name}`}
                        >
                          −
                        </button>
                        <span className="twiggy-qty">{item.quantity}</span>
                        <button
                          type="button"
                          className="twiggy-btn-icon twiggy-btn-icon-accent"
                          onClick={() => onQuantity(item, item.quantity + 1)}
                          disabled={busy || stale}
                          aria-label={`Increase ${item.name}`}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          className="twiggy-btn-plain"
                          onClick={() => onRemove(item)}
                          disabled={busy || stale}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="twiggy-ticket-card">
            <TicketFacts
              proof={cart.map_proof}
              fallbackEta={cart.eta}
              quantity={quantity}
              total={total}
            />
            <DeliveryProof proof={cart.map_proof} fallbackEta={cart.eta} compact showFacts={false} />
          </div>
        </>
      )}

      <div className="twiggy-ticket-total">
        <span className="twiggy-ticket-muted">Total</span>
        <strong>{stale ? "—" : <Rupee value={total} />}</strong>
      </div>

      <button
        type="button"
        className="twiggy-btn-primary"
        onClick={onPreview}
        disabled={busy || stale || loading || empty}
      >
        {busy && showItems ? "Preparing preview…" : "Preview order"}
      </button>
    </section>
  );
}
