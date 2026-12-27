"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  api,
  formatApiError,
  getStoredToken,
  normalizeDishes,
  normalizeRestaurants,
  normalizeUser,
} from "@/components/genie/api";
import { AuthPanel } from "@/components/genie/auth-panel";
import type { Dish, Restaurant, UserProfile } from "@/components/genie/types";
import { GroupCartStrip, type GroupCartSummary } from "@/components/group-cart-strip";

const STONE = "#1A1410";
const IVORY = "#F6EFE4";
const MUTED = "#C4B2A0";
const AMBER = "#E8A04A";
const LINE = "rgb(232 160 74 / 28%)";
const GLASS = "rgb(26 20 16 / 72%)";
const BODY = 'var(--font-outfit, "Outfit"), Outfit, "Segoe UI", sans-serif';
const DISPLAY = 'var(--font-fraunces, "Fraunces"), Fraunces, Georgia, serif';

const tap: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
  touchAction: "manipulation",
};

type GroupItem = {
  dish_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  unsafe?: boolean;
  unsafe_reason?: string | null;
  added_by_name?: string | null;
};

type GroupView = GroupCartSummary & {
  host_name?: string | null;
  expires_at?: string;
  items: GroupItem[];
};

type PreviewView = {
  confirmation_id: string | null;
  can_place?: boolean;
  message?: string;
  total?: number;
  requires_high_value_confirmation?: boolean;
};

function asGroup(value: unknown): GroupView | null {
  if (!value || typeof value !== "object") return null;
  const rec = value as Record<string, unknown>;
  const group = rec.group && typeof rec.group === "object" ? (rec.group as Record<string, unknown>) : rec;
  const code = typeof group.code === "string" ? group.code : "";
  if (!code) return null;
  const items = Array.isArray(group.items)
    ? group.items.flatMap((item) => {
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
    share_path: typeof group.share_path === "string" ? group.share_path : `/group/${code}`,
    is_host: group.is_host === true,
    host_name: typeof group.host_name === "string" ? group.host_name : null,
    restaurant_name: typeof group.restaurant_name === "string" ? group.restaurant_name : null,
    item_count: typeof group.item_count === "number" ? group.item_count : items.length,
    total: typeof group.total === "number" ? group.total : 0,
    unsafe_count: typeof group.unsafe_count === "number" ? group.unsafe_count : 0,
    expires_at: typeof group.expires_at === "string" ? group.expires_at : undefined,
    items,
  };
}

export function GroupOrder({
  code,
  user,
  onClose,
}: {
  code?: string | null;
  user: UserProfile;
  onClose?: () => void;
}) {
  const [group, setGroup] = useState<GroupView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restaurantId, setRestaurantId] = useState<string>("");
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [preview, setPreview] = useState<PreviewView | null>(null);
  const [placedId, setPlacedId] = useState<string | null>(null);

  const city = user.city?.trim() ?? "";

  const refresh = useCallback(async (nextCode: string) => {
    const body = await api(`/api/groups/${encodeURIComponent(nextCode)}`);
    const next = asGroup(body);
    setGroup(next);
    if (next?.code) {
      window.localStorage.setItem("twiggy_open_group", next.code);
    }
    return next;
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      setBusy(true);
      setError(null);
      try {
        if (code) {
          await refresh(code);
        } else {
          const listed = (await api("/api/groups")) as { groups?: unknown[] };
          const existing = Array.isArray(listed.groups) ? asGroup(listed.groups[0]) : null;
          if (existing?.code) {
            await refresh(existing.code);
          } else {
            const created = await api("/api/groups", { method: "POST" });
            const next = asGroup(created);
            if (!cancelled) {
              setGroup(next);
              if (next?.code) window.localStorage.setItem("twiggy_open_group", next.code);
            }
          }
        }
      } catch (err) {
        if (!cancelled) setError(formatApiError(err, code ? "GET /api/groups/:code" : "POST /api/groups"));
      } finally {
        if (!cancelled) setBusy(false);
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [code, refresh]);

  useEffect(() => {
    if (!city) return;
    let cancelled = false;
    void api(`/api/restaurants?city=${encodeURIComponent(city)}&orderable=true`)
      .then((body) => {
        if (cancelled) return;
        const next = normalizeRestaurants(body).filter((restaurant) => restaurant.is_open !== false);
        setRestaurants(next);
        setRestaurantId((current) => current || next[0]?.id || "");
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(formatApiError(err, "GET /api/restaurants"));
      });
    return () => {
      cancelled = true;
    };
  }, [city]);

  useEffect(() => {
    if (!restaurantId) {
      return;
    }
    let cancelled = false;
    void api(`/api/restaurants/${encodeURIComponent(restaurantId)}/menu`)
      .then((body) => {
        if (!cancelled) setDishes(normalizeDishes(body));
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(formatApiError(err, "GET /api/restaurants/:id/menu"));
      });
    return () => {
      cancelled = true;
    };
  }, [restaurantId]);

  const shareUrl = useMemo(() => {
    if (!group?.code || typeof window === "undefined") return group?.share_path ?? "";
    return `${window.location.origin}/group/${group.code}`;
  }, [group]);

  async function addDish(dish: Dish) {
    if (!group?.code) return;
    setBusy(true);
    setError(null);
    setPreview(null);
    try {
      const body = await api(`/api/groups/${encodeURIComponent(group.code)}/items`, {
        method: "POST",
        body: JSON.stringify({ dish_id: dish.id, quantity: 1 }),
      });
      setGroup(asGroup(body));
    } catch (err) {
      setError(formatApiError(err, "POST /api/groups/:code/items"));
    } finally {
      setBusy(false);
    }
  }

  async function previewOrder() {
    if (!group?.code) return;
    setBusy(true);
    setError(null);
    try {
      const body = (await api(`/api/groups/${encodeURIComponent(group.code)}/preview`, {
        method: "POST",
        body: JSON.stringify({}),
      })) as PreviewView;
      setPreview(body);
      await refresh(group.code);
    } catch (err) {
      setError(formatApiError(err, "POST /api/groups/:code/preview"));
    } finally {
      setBusy(false);
    }
  }

  async function placeOrder() {
    if (!group?.code || !preview?.confirmation_id) return;
    setBusy(true);
    setError(null);
    try {
      const body = (await api(`/api/groups/${encodeURIComponent(group.code)}/place`, {
        method: "POST",
        body: JSON.stringify({ confirmation_id: preview.confirmation_id }),
      })) as { order?: { id?: string } };
      setPlacedId(body.order?.id ?? "placed");
      window.localStorage.removeItem("twiggy_open_group");
      setPreview(null);
    } catch (err) {
      setError(formatApiError(err, "POST /api/groups/:code/place"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="tg-group-order"
      style={{
        display: "grid",
        gap: 16,
        padding: 18,
        borderRadius: 28,
        border: `1px solid ${LINE}`,
        background: GLASS,
        color: IVORY,
        fontFamily: BODY,
        backdropFilter: "blur(18px)",
      }}
    >
      <style>{`
        .tg-group-order, .tg-group-order * { box-sizing: border-box; }
        .tg-group-order button, .tg-group-order select { font-family: ${BODY}; }
        .tg-group-order h2 { margin: 0; font-family: ${DISPLAY}; font-size: 1.7rem; letter-spacing: -0.03em; }
      `}</style>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h2>Group order</h2>
          <p style={{ margin: "6px 0 0", color: MUTED }}>
            Friends add dishes. Only the host can preview and confirm with Yes.
          </p>
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            style={{
              ...tap,
              borderRadius: 999,
              border: `1px solid ${LINE}`,
              background: "transparent",
              color: IVORY,
              padding: "0 16px",
              cursor: "pointer",
            }}
          >
            Close
          </button>
        ) : null}
      </div>

      {error ? (
        <p role="alert" style={{ margin: 0, color: AMBER }}>
          {error}
        </p>
      ) : null}

      {placedId ? (
        <p role="status" style={{ margin: 0 }}>
          Group order placed{placedId !== "placed" ? ` · ${placedId}` : ""}.
        </p>
      ) : null}

      {group ? (
        <>
          <p style={{ margin: 0 }}>
            Share link:{" "}
            <a href={group.share_path} style={{ color: AMBER }}>
              {shareUrl || group.share_path}
            </a>
          </p>
          <p style={{ margin: 0, color: MUTED, fontSize: 14 }}>
            Code {group.code}
            {group.host_name ? ` · Host ${group.host_name}` : ""}
            {group.expires_at ? ` · Expires ${new Date(group.expires_at).toLocaleString()}` : ""}
          </p>
          <GroupCartStrip group={group} />
        </>
      ) : (
        <p role="status">{busy ? "Opening the group table…" : "No group is open."}</p>
      )}

      {city ? (
        <label style={{ display: "grid", gap: 8 }}>
          <span>Kitchen in {city}</span>
          <select
            value={restaurantId}
            onChange={(event) => setRestaurantId(event.target.value)}
            style={{
              ...tap,
              borderRadius: 16,
              border: `1px solid ${LINE}`,
              background: STONE,
              color: IVORY,
              padding: "0 12px",
            }}
          >
            {restaurants.map((restaurant) => (
              <option key={restaurant.id} value={restaurant.id}>
                {restaurant.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p style={{ margin: 0, color: MUTED }}>Save a city before adding dishes.</p>
      )}

      <div style={{ display: "grid", gap: 8, maxHeight: 280, overflow: "auto" }}>
        {dishes.slice(0, 24).map((dish) => (
          <div
            key={dish.id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 10,
              alignItems: "center",
              padding: "8px 0",
              borderBottom: `1px solid ${LINE}`,
            }}
          >
            <div>
              <p style={{ margin: 0, fontWeight: 650 }}>{dish.name}</p>
              <p style={{ margin: 0, color: MUTED, fontSize: 14 }}>
                {typeof dish.price === "number" ? `₹${dish.price}` : "Price n/a"} · {dish.id}
              </p>
            </div>
            <button
              type="button"
              disabled={busy || !group}
              onClick={() => void addDish(dish)}
              style={{
                ...tap,
                borderRadius: 999,
                border: 0,
                background: AMBER,
                color: STONE,
                fontWeight: 700,
                padding: "0 14px",
                cursor: "pointer",
              }}
            >
              Add
            </button>
          </div>
        ))}
      </div>

      {group?.is_host ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button
            type="button"
            disabled={busy || !group.items.length}
            onClick={() => void previewOrder()}
            style={{
              ...tap,
              borderRadius: 999,
              border: `1px solid ${LINE}`,
              background: "transparent",
              color: IVORY,
              padding: "0 16px",
              cursor: "pointer",
            }}
          >
            Preview
          </button>
          <button
            type="button"
            disabled={busy || !preview?.confirmation_id}
            onClick={() => void placeOrder()}
            style={{
              ...tap,
              borderRadius: 999,
              border: 0,
              background: AMBER,
              color: STONE,
              fontWeight: 700,
              padding: "0 16px",
              cursor: "pointer",
            }}
          >
            Yes
          </button>
        </div>
      ) : (
        <p style={{ margin: 0, color: MUTED }}>Only the host can preview and confirm.</p>
      )}

      {preview ? (
        <p role="status" style={{ margin: 0 }}>
          {preview.message ?? "Preview ready."}{" "}
          {preview.confirmation_id
            ? "Nothing is placed until Yes."
            : "Yes stays unavailable until the cart is safe."}
        </p>
      ) : null}
    </section>
  );
}

export function GroupOrderPage({ code }: { code: string }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!getStoredToken()) {
        if (!cancelled) setReady(true);
        return;
      }
      try {
        const body = await api("/api/me");
        if (!cancelled) setUser(normalizeUser(body));
      } catch (err) {
        if (!cancelled) setError(formatApiError(err, "GET /api/me"));
      } finally {
        if (!cancelled) setReady(true);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main
      style={{
        minHeight: "100dvh",
        padding: "24px 16px 40px",
        background: STONE,
        color: IVORY,
        fontFamily: BODY,
      }}
    >
      <div style={{ maxWidth: 760, margin: "0 auto", display: "grid", gap: 16 }}>
        <p style={{ margin: 0, fontFamily: DISPLAY, fontSize: "2rem" }}>Twiggy Genie</p>
        {!ready ? <p role="status">Checking the table…</p> : null}
        {ready && !user ? (
          <>
            <p style={{ margin: 0, color: MUTED }}>Sign in to join this group order.</p>
            {error ? <p role="alert">{error}</p> : null}
            <AuthPanel onAuthed={(next) => setUser(next)} />
          </>
        ) : null}
        {ready && user ? <GroupOrder code={code} user={user} /> : null}
      </div>
    </main>
  );
}
