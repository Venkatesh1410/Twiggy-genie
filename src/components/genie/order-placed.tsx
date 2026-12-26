"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Rupee } from "@/components/genie/dish-meta";
import type { OrderState } from "@/components/genie/types";

export function OrderPlaced({
  order,
  onTrack,
}: {
  order: OrderState;
  onTrack: () => void;
}) {
  const eta =
    order.map_proof?.expected_delivery_minutes ??
    order.map_proof?.scored_eta_minutes ??
    order.eta;

  return (
    <Card className="twiggy-panel twiggy-placed">
      <CardHeader>
        <p className="twiggy-kicker">Kitchen ticket</p>
        <CardTitle className="text-3xl font-bold tracking-tight text-white">
          Order placed
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p className="text-sm text-[#C8C8C8]">
          The kitchen has the ticket. Track it from here, or cancel while the order is still
          placed or accepted.
        </p>
        <dl className="twiggy-placed-grid">
          <div>
            <dt>Order id</dt>
            <dd className="font-mono">{order.id}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>
              <Rupee value={order.total} />
            </dd>
          </div>
          <div>
            <dt>ETA</dt>
            <dd>{typeof eta === "number" ? `${eta} min` : "ETA is still being scored"}</dd>
          </div>
        </dl>
        <Button type="button" className="h-12 w-full" onClick={onTrack}>
          Track order
        </Button>
      </CardContent>
    </Card>
  );
}
