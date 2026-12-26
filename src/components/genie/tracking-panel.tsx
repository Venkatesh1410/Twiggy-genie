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
    <Card className="border-primary/30 bg-card/95 shadow-lg">
      <CardHeader>
        <CardTitle>Order on the way</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {error ? (
          <div className="grid gap-2 rounded-md bg-destructive/10 px-2 py-1.5 text-destructive" role="alert">
            <p>{error}</p>
            <Button type="button" variant="secondary" className="h-10" onClick={onRefresh}>
              Retry
            </Button>
          </div>
        ) : null}
        <p className="rounded-md bg-primary/10 px-2 py-1.5 font-medium" role="status">
          Status: {order.status ?? "checking kitchen…"}
        </p>
        <p className="text-xs text-muted-foreground">
          Order <span className="font-mono">{order.id}</span>
          {typeof order.eta === "number" ? ` · ETA ${order.eta} min` : ""}
          {typeof order.total === "number" ? " · " : ""}
          {typeof order.total === "number" ? <Rupee value={order.total} /> : null}
          {order.restaurant_name ? ` · ${order.restaurant_name}` : ""}
        </p>
        <p className="text-xs text-muted-foreground">Tracking updates on its own every few seconds.</p>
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
