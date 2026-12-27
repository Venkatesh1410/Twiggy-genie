"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { api } from "@/components/genie/api";

const STONE = "#1A1410";
const IVORY = "#F6EFE4";
const MUTED = "#C4B2A0";
const AMBER = "#E8A04A";
const LINE = "rgb(232 160 74 / 28%)";
const GLASS = "rgb(26 20 16 / 72%)";
const BODY = 'var(--font-outfit, "Outfit"), Outfit, "Segoe UI", sans-serif';

const tap: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
  touchAction: "manipulation",
};

export type GroupCartItemSummary = {
  dish_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  unsafe?: boolean;
  unsafe_reason?: string | null;
  added_by_name?: string | null;
};

export type GroupCartSummary = {
  code: string;
  share_path?: string;
  is_host?: boolean;
  restaurant_name?: string | null;
  item_count?: number;
  total?: number;
  unsafe_count?: number;
  items?: GroupCartItemSummary[];
};

function asGroup(value: unknown): GroupCartSummary | null {
  if (!value || typeof value !== "object") return null;
  const rec = value as Record<string, unknown>;
  const code = typeof rec.code === "string" ? rec.code : "";
  if (!code) return null;
  const items = Array.isArray(rec.items)
    ? rec.items.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const row = item as Record<string, unknown>;
        if (typeof row.dish_id !== "string" || typeof row.name !== "string") return [];
        return [
          {
            dish_id: row.dish_id,
            name: row.name,
            quantity: typeof row.quantity === "number" ? row.quantity : 1,
            unit_price: typeof row.unit_price === "number" ? row.unit_price : 0,
            unsafe: row.unsafe === true,
            unsafe_reason: typeof row.unsafe_reason === "string" ? row.unsafe_reason : null,
            added_by_name: typeof row.added_by_name === "string" ? row.added_by_name : null,
          },
        ];
      })
    : [];
  return {
    code,
    share_path: typeof rec.share_path === "string" ? rec.share_path : `/group/${code}`,
    is_host: rec.is_host === true,
    restaurant_name: typeof rec.restaurant_name === "string" ? rec.restaurant_name : null,
    item_count: typeof rec.item_count === "number" ? rec.item_count : items.length,
    total: typeof rec.total === "number" ? rec.total : 0,
    unsafe_count: typeof rec.unsafe_count === "number" ? rec.unsafe_count : 0,
    items,
  };
}

export function GroupCartStrip({
  group,
  onOpen,
}: {
  group?: GroupCartSummary | null;
  onOpen?: (code: string) => void;
}) {
  const [fetched, setFetched] = useState<GroupCartSummary | null>(null);

  useEffect(() => {
    if (group !== undefined) return;
    let cancelled = false;
    void api<{ groups?: unknown[] }>("/api/groups")
      .then((body) => {
        if (cancelled) return;
        const first = Array.isArray(body.groups) ? asGroup(body.groups[0]) : null;
        setFetched(first);
      })
      .catch(() => {
        if (cancelled) return;
        setFetched(null);
      });
    return () => {
      cancelled = true;
    };
  }, [group]);

  const loaded = group !== undefined ? group : fetched;
  if (!loaded) {
    return null;
  }

  const href = loaded.share_path || `/group/${loaded.code}`;
  const count = loaded.item_count ?? loaded.items?.length ?? 0;

  return (
    <aside
      className="tg-group-strip"
      style={{
        display: "grid",
        gap: 10,
        padding: 14,
        borderRadius: 22,
        border: `1px solid ${LINE}`,
        background: GLASS,
        color: IVORY,
        fontFamily: BODY,
        backdropFilter: "blur(16px)",
      }}
    >
      <style>{`
        .tg-group-strip, .tg-group-strip * { box-sizing: border-box; }
        .tg-group-strip button, .tg-group-strip a { font-family: ${BODY}; }
      `}</style>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
            Group cart · {loaded.code}
          </p>
          <p style={{ margin: "4px 0 0", color: MUTED, fontSize: 14 }}>
            {loaded.restaurant_name ? `${loaded.restaurant_name} · ` : ""}
            {count} {count === 1 ? "dish" : "dishes"}
            {typeof loaded.total === "number" ? ` · ₹${loaded.total}` : ""}
            {loaded.is_host ? " · You host" : ""}
          </p>
        </div>
        {onOpen ? (
          <button
            type="button"
            onClick={() => onOpen(loaded.code)}
            style={{
              ...tap,
              borderRadius: 999,
              border: `1px solid ${LINE}`,
              background: AMBER,
              color: STONE,
              fontWeight: 700,
              padding: "0 16px",
              cursor: "pointer",
            }}
          >
            Open group
          </button>
        ) : (
          <a
            href={href}
            style={{
              ...tap,
              display: "inline-flex",
              alignItems: "center",
              borderRadius: 999,
              border: `1px solid ${LINE}`,
              background: AMBER,
              color: STONE,
              fontWeight: 700,
              padding: "0 16px",
              textDecoration: "none",
            }}
          >
            Open group
          </a>
        )}
      </div>
      {loaded.items && loaded.items.length > 0 ? (
        <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
          {loaded.items.map((item) => (
            <li key={item.dish_id} style={{ color: item.unsafe ? AMBER : IVORY, fontSize: 14 }}>
              {item.quantity} × {item.name} · ₹{item.unit_price}
              {item.added_by_name ? ` · ${item.added_by_name}` : ""}
              {item.unsafe ? " · Unsafe for host" : ""}
            </li>
          ))}
        </ul>
      ) : (
        <p style={{ margin: 0, color: MUTED, fontSize: 14 }}>No shared dishes yet.</p>
      )}
      {loaded.unsafe_count ? (
        <p role="status" style={{ margin: 0, color: AMBER, fontSize: 14 }}>
          {loaded.unsafe_count} dish{loaded.unsafe_count === 1 ? "" : "es"} marked unsafe for the host before Yes.
        </p>
      ) : null}
    </aside>
  );
}
