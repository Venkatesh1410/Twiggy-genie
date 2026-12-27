"use client";

import { Rupee } from "@/components/genie/dish-meta";
import {
  DeliveryProof,
  DishPhoto,
  TicketStyles,
  deliveryEtaMinutes,
} from "@/components/genie/delivery-proof";
import type { OrderState } from "@/components/genie/types";

export function OrderPlaced({
  order,
  onTrack,
}: {
  order: OrderState;
  onTrack: () => void;
}) {
  const items = order.items ?? [];
  const eta = deliveryEtaMinutes(order.map_proof, order.eta);
  const dishLabel =
    items.length === 0
      ? null
      : items
          .map((item) => (item.quantity > 1 ? `${item.quantity} × ${item.name}` : item.name))
          .join(", ");

  return (
    <section className="twiggy-ticket twiggy-panel twiggy-placed">
      <TicketStyles />
      <div>
        <p className="twiggy-ticket-accent" style={{ margin: 0, fontWeight: 650 }}>
          {order.status ?? "Placed"}
        </p>
        <h2>Order placed</h2>
      </div>

      {!order.id ? (
        <p role="status" style={{ margin: 0 }}>
          Loading order…
        </p>
      ) : (
        <p className="twiggy-ticket-muted" style={{ margin: 0, overflowWrap: "anywhere" }}>
          {order.id}
        </p>
      )}

      {items.length === 0 ? (
        <p className="twiggy-ticket-card" style={{ margin: 0 }}>
          Dishes will appear when the order loads.
        </p>
      ) : (
        <ul className="twiggy-ticket-list">
          {items.map((item) => (
            <li key={item.id} className="twiggy-ticket-card">
              <div className="twiggy-ticket-row twiggy-ticket-row-sm">
                <DishPhoto name={item.name} size="sm" />
                <div className="twiggy-ticket-split">
                  <div>
                    <p className="dish-name" style={{ margin: 0, fontSize: "1.25rem", lineHeight: 1.2 }}>
                      {item.name}
                    </p>
                    <p style={{ margin: "0.25rem 0 0" }}>Quantity {item.quantity}</p>
                  </div>
                  <p className="twiggy-ticket-price">
                    <Rupee
                      value={typeof item.price === "number" ? item.price * item.quantity : item.price}
                    />
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <dl className="twiggy-ticket-facts">
        <div>
          <dt>Dish</dt>
          <dd className="dish-name">{dishLabel ?? "Pending"}</dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>{typeof order.total === "number" ? <Rupee value={order.total} /> : "Pending"}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{order.status ?? "Placed"}</dd>
        </div>
        <div>
          <dt>Expected delivery</dt>
          <dd>{typeof eta === "number" ? `${eta} min` : "Pending"}</dd>
        </div>
      </dl>

      <DeliveryProof proof={order.map_proof} fallbackEta={order.eta} compact showFacts={false} />

      <button type="button" className="twiggy-btn-primary" onClick={onTrack}>
        Track order
      </button>
    </section>
  );
}
