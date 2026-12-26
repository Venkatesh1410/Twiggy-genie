"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DishCard } from "@/components/genie/delivery-proof";
import { Rupee } from "@/components/genie/dish-meta";
import type { OrderState } from "@/components/genie/types";

function statusCopy(status?: string) {
  switch (status) {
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
  const lookupFailed = Boolean(
    order.map_proof &&
      (!order.map_proof.road_lookup_available ||
        order.map_proof.road_km == null ||
        order.map_proof.road_minutes == null),
  );

  return (
    <Card className="twiggy-panel">
      <CardHeader>
        <p className="twiggy-kicker">Tracking</p>
        <CardTitle className="text-3xl font-bold tracking-tight text-white">Order on the way</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {error ? (
          <div className="twiggy-alert grid gap-2 px-3 py-2" role="alert">
            <p>{error} Retry to refresh this order.</p>
            <Button type="button" variant="outline" className="h-10" onClick={onRefresh}>
              Retry
            </Button>
          </div>
        ) : null}
        <p className="twiggy-status" role="status">
          Status: {order.status ?? "Checking the kitchen…"} · {statusCopy(order.status)}
        </p>
        <p className="text-sm">
          Order <span className="font-mono">{order.id}</span>
          {typeof order.total === "number" ? " · " : ""}
          {typeof order.total === "number" ? <Rupee value={order.total} /> : null}
          {order.restaurant_name ? ` · ${order.restaurant_name}` : ""}
        </p>
        {items.length === 0 ? (
          <DishCard
            name={order.restaurant_name ? `Ticket from ${order.restaurant_name}` : "Order ticket"}
            restaurant={order.restaurant_name}
            price={order.total}
            proof={order.map_proof}
            fallbackEta={order.eta}
          />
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
        {lookupFailed && order.map_proof ? (
          <p className="text-sm text-muted-foreground">
            The road lookup was unavailable. The dish card keeps the scored ETA of{" "}
            {order.map_proof.scored_eta_minutes} min. This is not live traffic.
          </p>
        ) : !order.map_proof ? (
          <p className="text-sm text-muted-foreground">
            {typeof order.eta === "number"
              ? `Map proof is not on this order yet. Scored ETA ${order.eta} min stays.`
              : "Map proof is not on this order yet. Tracking will fill the dish card when the ticket returns."}
          </p>
        ) : null}
        <p className="text-sm text-muted-foreground">Tracking updates on its own every few seconds.</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button type="button" variant="outline" className="h-10" onClick={onRefresh} disabled={busy}>
            Refresh tracking
          </Button>
          {order.status === "PLACED" || order.status === "ACCEPTED" ? (
            <Button type="button" variant="outline" className="h-10" onClick={onCancel} disabled={busy}>
              Cancel order
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
