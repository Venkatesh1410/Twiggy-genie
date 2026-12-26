"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DeliveryProof,
  DishCard,
  TRACKING_LOOK,
  deliveryEtaMinutes,
  roadLookupOk,
  trackingFont,
  trackingSurface,
} from "@/components/genie/delivery-proof";
import { Rupee } from "@/components/genie/dish-meta";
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

function statusCopy(status?: string) {
  switch (normalizeStatus(status)) {
    case "PLACED":
      return "The kitchen has the ticket.";
    case "ACCEPTED":
      return "The kitchen accepted the ticket.";
    case "PREPARING":
      return "The kitchen is cooking.";
    case "OUT_FOR_DELIVERY":
      return "The order is out for delivery.";
    case "DELIVERED":
      return "The order is delivered.";
    case "CANCELLED":
      return "This order was cancelled.";
    default:
      return "Checking the kitchen…";
  }
}

function statusTitle(status?: string) {
  switch (normalizeStatus(status)) {
    case "DELIVERED":
      return "Delivered";
    case "CANCELLED":
      return "Cancelled";
    case "OUT_FOR_DELIVERY":
      return "On the way to you";
    case "PREPARING":
      return "The kitchen is cooking.";
    case "ACCEPTED":
      return "The kitchen accepted the ticket.";
    case "PLACED":
      return "The kitchen has the ticket.";
    default:
      return "Checking the kitchen…";
  }
}

function bannerTitle(status?: string) {
  switch (normalizeStatus(status)) {
    case "DELIVERED":
      return "Delivered";
    case "CANCELLED":
      return "Cancelled";
    case "PREPARING":
      return "In the kitchen";
    case "ACCEPTED":
      return "Accepted";
    case "OUT_FOR_DELIVERY":
      return "On the way";
    default:
      return "Order placed";
  }
}

function stepIndex(status?: string) {
  const current = normalizeStatus(status);
  return STEPS.findIndex((step) => step.id === current);
}

const primaryButton = {
  minHeight: 44,
  minWidth: 44,
  background: TRACKING_LOOK.saffron,
  color: TRACKING_LOOK.cream,
  borderColor: TRACKING_LOOK.saffron,
  fontFamily: trackingFont,
} as const;

const outlineButton = {
  minHeight: 44,
  minWidth: 44,
  background: TRACKING_LOOK.cream,
  color: TRACKING_LOOK.brown,
  borderColor: TRACKING_LOOK.mutedSaffron,
  fontFamily: trackingFont,
} as const;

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
  const lookupFailed = Boolean(order.map_proof && !roadLookupOk(order.map_proof));
  const eta = deliveryEtaMinutes(order.map_proof, order.eta);
  const canCancel = status === "PLACED" || status === "ACCEPTED";
  const loading = Boolean(busy) || (!order.status && !error);
  const dishLabel =
    items.length === 0
      ? "Dish names will appear when the ticket returns"
      : items
          .map((item) => (item.quantity > 1 ? `${item.quantity} × ${item.name}` : item.name))
          .join(", ");

  return (
    <Card
      className="twiggy-panel overflow-hidden border-0"
      style={{
        ...trackingSurface,
        boxShadow: "0 18px 40px rgb(58 36 24 / 16%)",
      }}
    >
      <CardContent className="grid gap-4 px-4 pb-5 pt-4 text-sm sm:px-5" style={{ fontFamily: trackingFont }}>
        <style>{`
          @media (prefers-reduced-motion: reduce) {
            .twiggy-track-ticket, .twiggy-track-ticket * {
              animation: none !important;
              transition: none !important;
            }
          }
        `}</style>
        <div className="twiggy-track-ticket grid gap-4">
          <div>
            <p
              className="text-xs font-semibold uppercase tracking-[0.16em]"
              style={{ color: TRACKING_LOOK.saffron }}
            >
              Tracking
            </p>
            <h2
              className="mt-1 text-3xl font-bold tracking-tight"
              style={{ color: TRACKING_LOOK.brown, fontFamily: trackingFont }}
            >
              Your order
            </h2>
            <p className="mt-1 text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
              {statusTitle(order.status)}
            </p>
          </div>

          {error ? (
            <div
              className="grid gap-2 rounded-[1rem] px-3 py-3"
              role="alert"
              style={{
                border: `1px solid ${TRACKING_LOOK.terracotta}`,
                background: TRACKING_LOOK.creamDeep,
                color: TRACKING_LOOK.brown,
              }}
            >
              <p>{error} Retry to refresh this order.</p>
              <Button type="button" variant="outline" className="h-11" style={outlineButton} onClick={onRefresh}>
                Retry
              </Button>
            </div>
          ) : null}

          {loading ? (
            <p className="text-sm" role="status" style={{ color: TRACKING_LOOK.brown }}>
              {busy ? "Refreshing this order…" : "Checking the kitchen…"}
            </p>
          ) : null}

          <section
            className="grid gap-3 rounded-[1.15rem] p-4"
            style={{
              background: TRACKING_LOOK.creamDeep,
              border: `1px solid color-mix(in srgb, ${TRACKING_LOOK.mutedSaffron} 40%, ${TRACKING_LOOK.cream})`,
            }}
          >
            <p
              className="text-xs font-semibold uppercase tracking-[0.14em]"
              style={{ color: TRACKING_LOOK.saffron }}
            >
              Order details
            </p>
            <dl className="grid gap-3">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
                  Order id
                </dt>
                <dd
                  className="mt-1 text-base font-semibold"
                  style={{ color: TRACKING_LOOK.brown, overflowWrap: "anywhere" }}
                >
                  {order.id}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
                  Dish
                </dt>
                <dd className="mt-1 text-base" style={{ color: TRACKING_LOOK.brown }}>
                  {dishLabel}
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
                    Total
                  </dt>
                  <dd className="mt-1 text-base font-semibold" style={{ color: TRACKING_LOOK.brown }}>
                    {typeof order.total === "number" ? <Rupee value={order.total} /> : "Total is not on this ticket yet"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
                    Status
                  </dt>
                  <dd className="mt-1 text-base" style={{ color: TRACKING_LOOK.brown }}>
                    {order.status ?? "Checking the kitchen…"}
                  </dd>
                </div>
              </div>
            </dl>
          </section>

          <DeliveryProof proof={order.map_proof} fallbackEta={order.eta} tone="map" showFacts={false} />

          <div className="grid gap-1">
            <p className="text-sm font-medium" style={{ color: TRACKING_LOOK.brownSoft }}>
              {lookupFailed ? "Scored ETA" : "Arriving in"}
            </p>
            <p
              className="text-5xl font-bold leading-none tracking-tight sm:text-6xl"
              style={{ color: TRACKING_LOOK.brown, fontFamily: trackingFont }}
            >
              {typeof eta === "number" ? eta : "—"}
              <span className="ml-2 text-2xl font-semibold">min</span>
            </p>
            <p className="text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
              {lookupFailed
                ? "The road lookup was unavailable. This scored ETA stays on the ticket."
                : order.map_proof && roadLookupOk(order.map_proof)
                  ? `Kitchen ${order.map_proof.prep_minutes} min plus road ${order.map_proof.road_minutes} min.`
                  : typeof eta === "number"
                    ? "Map proof is not on this order yet. The scored ETA stays until the pins return."
                    : "ETA is still being scored."}
            </p>
          </div>

          <div
            className="rounded-[1.15rem] px-4 py-4"
            role="status"
            style={{
              background: `linear-gradient(90deg, ${TRACKING_LOOK.saffron} 0%, ${TRACKING_LOOK.terracotta} 100%)`,
              color: TRACKING_LOOK.cream,
            }}
          >
            <p className="text-xl font-bold tracking-tight">{bannerTitle(order.status)}</p>
            <p className="mt-1 text-sm font-semibold uppercase tracking-[0.08em]">
              {statusCopy(order.status)}
            </p>
          </div>

          {cancelled ? (
            <p className="text-sm" style={{ color: TRACKING_LOOK.terracotta }}>
              This ticket stopped before delivery. Refresh if the kitchen later updates the status.
            </p>
          ) : (
            <ol className="grid grid-cols-5 gap-1" aria-label="Order steps">
              {STEPS.map((step, index) => {
                const done = currentStep >= 0 && index <= currentStep;
                const current = index === currentStep;
                return (
                  <li key={step.id} className="grid justify-items-center gap-2 text-center">
                    <span
                      className="inline-flex size-11 items-center justify-center rounded-full text-sm font-bold"
                      style={{
                        background: done || current ? TRACKING_LOOK.saffron : TRACKING_LOOK.creamDeep,
                        color: done || current ? TRACKING_LOOK.cream : TRACKING_LOOK.brown,
                        border: `2px solid ${done || current ? TRACKING_LOOK.saffron : TRACKING_LOOK.mutedSaffron}`,
                      }}
                    >
                      {index + 1}
                    </span>
                    <span
                      className="text-[0.7rem] font-semibold leading-tight sm:text-xs"
                      style={{ color: current ? TRACKING_LOOK.saffron : TRACKING_LOOK.brownSoft }}
                    >
                      {step.label}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          {items.length === 0 ? (
            <p className="text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
              No dishes are listed on this ticket yet. The order id, total, and map proof still stay
              on this screen.
            </p>
          ) : (
            <ul className="grid gap-3">
              {items.map((item) => (
                <li key={item.id}>
                  <DishCard
                    name={item.name}
                    restaurant={item.restaurant_name ?? order.restaurant_name}
                    price={item.price}
                    quantity={item.quantity}
                    vegType={item.veg_type}
                    allergens={item.allergens}
                    proof={order.map_proof}
                    fallbackEta={order.eta}
                  />
                </li>
              ))}
            </ul>
          )}

          {order.map_proof ? (
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
                  Restaurant pin
                </dt>
                <dd className="mt-1 text-base" style={{ color: TRACKING_LOOK.brown }}>
                  {order.map_proof.restaurant_id}
                  <span className="mt-0.5 block text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
                    {order.map_proof.restaurant_pin.lat.toFixed(5)}, {order.map_proof.restaurant_pin.lng.toFixed(5)}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.1em]" style={{ color: TRACKING_LOOK.brownSoft }}>
                  User pin
                </dt>
                <dd className="mt-1 text-base" style={{ color: TRACKING_LOOK.brown }}>
                  {order.map_proof.user_pin.lat.toFixed(5)}, {order.map_proof.user_pin.lng.toFixed(5)}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
              {typeof order.eta === "number"
                ? `Map proof is not on this order yet. Scored ETA ${order.eta} min stays.`
                : "Map proof is not on this order yet. Tracking will fill the map when the ticket returns."}
            </p>
          )}

          <p className="text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
            Tracking updates on its own every few seconds.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="h-11"
              style={outlineButton}
              onClick={onRefresh}
              disabled={busy}
            >
              Refresh tracking
            </Button>
            {canCancel ? (
              <Button
                type="button"
                className="h-11"
                style={primaryButton}
                onClick={onCancel}
                disabled={busy}
              >
                Cancel order
              </Button>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
