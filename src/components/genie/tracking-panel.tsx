"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DeliveryProof } from "@/components/genie/delivery-proof";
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
    <Card className="twiggy-panel">
      <CardHeader>
        <p className="twiggy-kicker text-[#A7793D]">Kitchen</p>
        <CardTitle className="font-heading text-3xl">Order on the way</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {error ? (
          <div className="twiggy-alert grid gap-2 px-3 py-2" role="alert">
            <p>{error}</p>
            <Button type="button" variant="outline" className="h-10" onClick={onRefresh}>
              Retry
            </Button>
          </div>
        ) : null}
        <p className="twiggy-status" role="status">
          Status: {order.status ?? "checking kitchen…"}
        </p>
        <p className="text-xs text-muted-foreground">
          Order <span className="font-mono">{order.id}</span>
          {typeof order.eta === "number" ? ` · Scored ETA ${order.eta} min` : ""}
          {typeof order.total === "number" ? " · " : ""}
          {typeof order.total === "number" ? <Rupee value={order.total} /> : null}
          {order.restaurant_name ? ` · ${order.restaurant_name}` : ""}
        </p>
        <DeliveryProof proof={order.map_proof} />
        <p className="text-xs text-muted-foreground">Tracking updates on its own every few seconds.</p>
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
