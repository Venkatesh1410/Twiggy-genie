"use client";

import {
  DeliveryProof,
  DishPhoto,
  LOOK,
  TicketFacts,
  TicketStyles,
  deliveryEtaMinutes,
  rupeeLabel,
} from "@/components/genie/delivery-proof";
import type { OrderState } from "@/components/genie/types";

const STEPS = [
  { id: "PLACED", label: "Placed" },
  { id: "ACCEPTED", label: "Accepted" },
  { id: "PREPARING", label: "Preparing" },
  { id: "OUT_FOR_DELIVERY", label: "Out for delivery" },
  { id: "DELIVERED", label: "Delivered" },
] as const;

function normalizeStatus(status?: string) {
  return status?.trim().toUpperCase() ?? "";
}

function statusLabel(status?: string) {
  switch (normalizeStatus(status)) {
    case "PLACED":
      return "Placed";
    case "ACCEPTED":
      return "Accepted";
    case "PREPARING":
      return "Preparing";
    case "OUT_FOR_DELIVERY":
      return "Out for delivery";
    case "DELIVERED":
      return "Delivered";
    case "CANCELLED":
      return "Cancelled";
    default:
      return status?.trim() || "Checking";
  }
}

function stepIndex(status?: string) {
  const current = normalizeStatus(status);
  return STEPS.findIndex((step) => step.id === current);
}

export function TrackingPanel({
  order,
  error,
  busy,
  onRefresh,
  onCancel,
}: {
  order: OrderState;
  error?: string | null;
  busy?: boolean;
  onRefresh: () => void;
  onCancel: () => void;
}) {
  const items = order.items ?? [];
  const status = normalizeStatus(order.status);
  const cancelled = status === "CANCELLED";
  const currentStep = stepIndex(order.status);
  const eta = deliveryEtaMinutes(order.map_proof, order.eta);
  const canCancel = status === "PLACED" || status === "ACCEPTED";
  const loading = !order.status && !error;
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <section className="twiggy-ticket twiggy-panel twiggy-track-ticket">
      <TicketStyles />
      <div className="twiggy-ticket-head">
        <div>
          <p className="twiggy-ticket-accent" style={{ margin: 0, fontWeight: 650 }}>
            {statusLabel(order.status)}
          </p>
          <h2>Tracking</h2>
        </div>
        <button type="button" className="twiggy-btn-ghost" onClick={onRefresh} disabled={busy}>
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

      {loading ? (
        <p role="status" style={{ margin: 0 }}>
          {busy ? "Refreshing order…" : "Loading tracking…"}
        </p>
      ) : null}

      <div className="twiggy-ticket-total">
        <span className="twiggy-ticket-muted">Status</span>
        <strong>{statusLabel(order.status)}</strong>
      </div>
      <div className="twiggy-ticket-total">
        <span className="twiggy-ticket-muted">ETA</span>
        <strong className="twiggy-ticket-eta">{typeof eta === "number" ? `${eta} min` : "Pending"}</strong>
      </div>
      <div className="twiggy-ticket-total">
        <span className="twiggy-ticket-muted">Total</span>
        <strong>{typeof order.total === "number" ? rupeeLabel(order.total) : "Pending"}</strong>
      </div>

      {items.length > 0 ? (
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
                    {item.restaurant_name?.trim() || order.restaurant_name?.trim() ? (
                      <p className="twiggy-ticket-muted" style={{ margin: "0.25rem 0 0" }}>
                        {item.restaurant_name?.trim() || order.restaurant_name}
                      </p>
                    ) : null}
                  </div>
                  <p className="twiggy-ticket-price">
                    {rupeeLabel(typeof item.price === "number" ? item.price * item.quantity : undefined)}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <TicketFacts
        proof={order.map_proof}
        fallbackEta={order.eta}
        quantity={items.length > 0 ? quantity : undefined}
      />
      <DeliveryProof proof={order.map_proof} fallbackEta={order.eta} compact showFacts={false} />

      {cancelled ? (
        <p className="twiggy-ticket-accent" role="status" style={{ margin: 0, fontWeight: 650 }}>
          Cancelled
        </p>
      ) : (
        <ol className="twiggy-steps" aria-label="Order status">
          {STEPS.map((step, index) => {
            const done = currentStep >= 0 && index <= currentStep;
            const current = index === currentStep;
            return (
              <li key={step.id}>
                <span
                  className="twiggy-step-dot"
                  style={{
                    background: done || current ? LOOK.accent : LOOK.card,
                    color: done || current ? LOOK.stone : LOOK.ink,
                    border: `2px solid ${done || current ? LOOK.accent : LOOK.line}`,
                  }}
                >
                  {index + 1}
                </span>
                <span
                  className="twiggy-step-label"
                  style={{ color: current ? LOOK.accent : LOOK.inkSoft }}
                >
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {canCancel ? (
        <button type="button" className="twiggy-btn-ink" onClick={onCancel} disabled={busy}>
          Cancel order
        </button>
      ) : null}
    </section>
  );
}
