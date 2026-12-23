import { LIFECYCLE, type OrderStatus } from "./types";

export function simulatorStepMs(): number {
  const raw = Number(process.env.SIMULATOR_STEP_MS ?? 20000);
  return Number.isFinite(raw) && raw > 0 ? raw : 20000;
}

/**
 * Status is derived from elapsed time since placed_at so a process restart
 * still advances the order. SIMULATOR_STEP_MS is the gap between states.
 * PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
 */
export function statusFromPlacedAt(
  placedAt: Date | string,
  now = Date.now(),
  storedStatus?: string | null,
): OrderStatus {
  if (storedStatus === "CANCELLED") return "CANCELLED";
  const start = placedAt instanceof Date ? placedAt.getTime() : new Date(placedAt).getTime();
  const elapsed = Math.max(0, now - start);
  const index = Math.min(LIFECYCLE.length - 1, Math.floor(elapsed / simulatorStepMs()));
  return LIFECYCLE[index] ?? "PLACED";
}

export function canCancel(status: OrderStatus): boolean {
  return status === "PLACED" || status === "ACCEPTED";
}
