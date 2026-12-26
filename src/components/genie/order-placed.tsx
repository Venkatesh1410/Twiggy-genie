"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DeliveryProof,
  TRACKING_LOOK,
  deliveryEtaMinutes,
  roadLookupOk,
  trackingFont,
  trackingSurface,
} from "@/components/genie/delivery-proof";
import { Rupee } from "@/components/genie/dish-meta";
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
  const lookupFailed = Boolean(order.map_proof && !roadLookupOk(order.map_proof));
  const dishLabel =
    items.length === 0
      ? "Dish names will appear when the ticket returns"
      : items
          .map((item) => (item.quantity > 1 ? `${item.quantity} × ${item.name}` : item.name))
          .join(", ");

  return (
    <Card
      className="twiggy-panel twiggy-placed overflow-hidden border-0"
      style={{
        ...trackingSurface,
        boxShadow: "0 18px 40px rgb(58 36 24 / 16%)",
      }}
    >
      <CardContent className="grid gap-4 px-4 pb-5 pt-4 sm:px-5" style={{ fontFamily: trackingFont }}>
        <style>{`
          @media (prefers-reduced-motion: reduce) {
            .twiggy-placed, .twiggy-placed * {
              animation: none !important;
              transition: none !important;
            }
          }
        `}</style>
        <div>
          <p
            className="text-xs font-semibold uppercase tracking-[0.16em]"
            style={{ color: TRACKING_LOOK.saffron }}
          >
            Kitchen ticket
          </p>
          <h2
            className="mt-1 text-3xl font-bold tracking-tight"
            style={{ color: TRACKING_LOOK.brown, fontFamily: trackingFont }}
          >
            Your order
          </h2>
          <p className="mt-1 text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
            Order placed
          </p>
        </div>

        {!order.id ? (
          <p className="text-sm" role="status" style={{ color: TRACKING_LOOK.brown }}>
            The order ticket is still loading. Open tracking in a moment.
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
                {order.id || "Order id is still loading"}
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
                  {order.status ?? "PLACED"}
                </dd>
              </div>
            </div>
          </dl>
        </section>

        <Button
          type="button"
          className="h-12 w-full"
          onClick={onTrack}
          style={{
            minHeight: 44,
            minWidth: 44,
            background: TRACKING_LOOK.saffron,
            color: TRACKING_LOOK.cream,
            borderColor: TRACKING_LOOK.saffron,
            fontFamily: trackingFont,
          }}
        >
          Track order
        </Button>

        <DeliveryProof proof={order.map_proof} fallbackEta={order.eta} tone="map" showFacts={false} />

        <div className="grid gap-1">
          <p className="text-sm font-medium" style={{ color: TRACKING_LOOK.brownSoft }}>
            {lookupFailed ? "Scored ETA" : "Arriving in"}
          </p>
          <p
            className="text-5xl font-bold leading-none tracking-tight"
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
                  ? "Map proof is not on this ticket yet. The scored ETA stays until the pins return."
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
          <p className="text-xl font-bold tracking-tight">Order placed</p>
          <p className="mt-1 text-sm font-semibold uppercase tracking-[0.08em]">
            The kitchen has the ticket.
          </p>
        </div>

        <ol className="grid grid-cols-5 gap-1" aria-label="Order steps">
          {["Placed", "Accepted", "Preparing", "Out for delivery", "Delivered"].map((label, index) => (
            <li key={label} className="grid justify-items-center gap-2 text-center">
              <span
                className="inline-flex size-11 items-center justify-center rounded-full text-sm font-bold"
                style={{
                  background: index === 0 ? TRACKING_LOOK.saffron : TRACKING_LOOK.creamDeep,
                  color: index === 0 ? TRACKING_LOOK.cream : TRACKING_LOOK.brown,
                  border: `2px solid ${index === 0 ? TRACKING_LOOK.saffron : TRACKING_LOOK.mutedSaffron}`,
                }}
              >
                {index + 1}
              </span>
              <span
                className="text-[0.7rem] font-semibold leading-tight sm:text-xs"
                style={{ color: index === 0 ? TRACKING_LOOK.saffron : TRACKING_LOOK.brownSoft }}
              >
                {label}
              </span>
            </li>
          ))}
        </ol>

        {items.length === 0 ? (
          <p className="text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
            No dishes are listed on this ticket yet. Track the order to refresh the kitchen ticket.
          </p>
        ) : null}

        <p className="text-sm" style={{ color: TRACKING_LOOK.brownSoft }}>
          The kitchen has the ticket. Track it from here, or cancel while the order is still placed
          or accepted.
        </p>
      </CardContent>
    </Card>
  );
}
