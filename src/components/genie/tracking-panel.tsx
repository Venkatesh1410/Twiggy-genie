"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Rupee } from "@/components/genie/dish-meta";
import type { OrderState } from "@/components/genie/types";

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
  return (
    <Card className="bg-card/95 shadow-lg">
      <CardHeader>
        <CardTitle>Order on the way</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {error ? (
          <p className="rounded-md bg-destructive/10 px-2 py-1.5 text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <p>
          Order <span className="font-mono">{order.id}</span>
        </p>
        <p>Status: {order.status ?? "checking kitchen…"}</p>
        {typeof order.eta === "number" ? <p>ETA {order.eta} min</p> : null}
        {typeof order.total === "number" ? (
          <p>
            Total <Rupee value={order.total} />
          </p>
        ) : null}
        {order.restaurant_name ? <p>{order.restaurant_name}</p> : null}
        <div className="flex flex-wrap gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onRefresh} disabled={busy}>
            Refresh tracking
          </Button>
          {order.status === "PLACED" || order.status === "ACCEPTED" ? (
            <Button type="button" variant="destructive" onClick={onCancel} disabled={busy}>
              Cancel order
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
