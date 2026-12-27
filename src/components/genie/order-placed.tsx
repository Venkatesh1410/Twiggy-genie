"use client";

import {
  DeliveryProof,
  DishPhoto,
  TicketFacts,
  TicketStyles,
  deliveryEtaMinutes,
  rupeeLabel,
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
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0);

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
        <p style={{ margin: 0 }}>Dishes will appear when the order loads.</p>
      ) : (
        <ul className="twiggy-ticket-list">
          {items.map((item) => (
            <li key={item.id}>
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
                    {rupeeLabel(typeof item.price === "number" ? item.price * item.quantity : undefined)}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="twiggy-ticket-total">
        <span className="twiggy-ticket-muted">Total</span>
        <strong>{typeof order.total === "number" ? rupeeLabel(order.total) : "Pending"}</strong>
      </div>
      <div className="twiggy-ticket-total">
        <span className="twiggy-ticket-muted">ETA</span>
        <strong className="twiggy-ticket-eta">{typeof eta === "number" ? `${eta} min` : "Pending"}</strong>
      </div>

      <TicketFacts
        proof={order.map_proof}
        fallbackEta={order.eta}
        quantity={items.length > 0 ? quantity : undefined}
      />
      <DeliveryProof proof={order.map_proof} fallbackEta={order.eta} compact showFacts={false} />

      <button type="button" className="twiggy-btn-primary" onClick={onTrack}>
        Track order
      </button>
    </section>
  );
}
