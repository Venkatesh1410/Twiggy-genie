"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { api, formatApiError, normalizeCart, normalizePreview, streamChat } from "@/components/genie/api";
import { GenieDishCard, type GenieDishFacts } from "@/components/genie/genie-dish-card";
import { EXAMPLE_PROMPT, type CartState, type ChatMessage, type OrderState, type PreviewState, type ToolTrace } from "@/components/genie/types";
import { asMapProof } from "@/lib/map-proof-types";

const CREAM = "#F6EFE4";
const BROWN = "#3A2418";
const SAFFRON = "#E36A2C";
const TERRACOTTA = "#C4512A";
const MUTED_SAFFRON = "#E08A3C";
const FONT = '"Plus Jakarta Sans", var(--font-plus-jakarta), ui-sans-serif, sans-serif';
const PHOTOS = ["/food/table.jpg", "/food/curry.jpg", "/food/dosa.jpg"] as const;

export function isRefusalReply(text: string) {
  return /I could not|I will not|I won't|I cannot (?:bring|add|serve|order|place|find|take|offer|send|use|include|switch)|I can't (?:bring|add|serve|order|place|find|take|offer|send|use|include|switch)|Nothing safe matched|cannot take orders|cannot add|on the user allergen list|is closed|not jain_friendly|could not place|could not add|could not find a safe|could not find a dish|could not find a restaurant|could not switch|saved profile|change your profile|order within the saved profile|Ask for a vegetarian dish|catalogue is (?:missing|empty|unavailable|not loaded|not ready)|catalogue (?:missing|unavailable|could not be loaded)|not in the (?:Twiggy Genie )?catalogue|not in the Twiggy Genie catalogue|no (?:dish|dishes|restaurant|restaurants|kitchen|kitchens) in the catalogue|catalogue has no|kitchens? (?:are|is) (?:missing|unavailable|not loaded)|order within the profile|Genie wants to help with a vegetarian dish|I (?:must|have to) refuse|isn't safe|is not safe|not safe for|does not fit|doesn't fit|I won't bring|I can't bring|I cannot bring|leave the cart (?:as|unchanged)|cart (?:stays|was left) unchanged|stays off the table|I have to say no/i.test(
    text,
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asStringList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((item): item is string => typeof item === "string");
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return value;
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

function TraceReceipt({ traces }: { traces: ToolTrace[] }) {
  if (traces.length === 0) return null;
  return (
    <details
      style={{
        marginTop: "0.55rem",
        borderTop: `1px solid color-mix(in srgb, ${SAFFRON} 22%, ${CREAM})`,
        paddingTop: "0.2rem",
        color: BROWN,
      }}
    >
      <summary
        style={{
          cursor: "pointer",
          fontWeight: 600,
          minHeight: 44,
          display: "flex",
          alignItems: "center",
        }}
      >
        What Genie checked
      </summary>
      <ol style={{ margin: "0.35rem 0 0.4rem", paddingLeft: "1.15rem", display: "grid", gap: "0.4rem" }}>
        {traces.map((trace) => (
          <li key={`${trace.id}-${trace.status}`}>
            {trace.name} · {trace.status}
            {typeof trace.result === "string" ? ` · ${trace.result}` : ""}
          </li>
        ))}
      </ol>
    </details>
  );
}

function stripDeliveryProof(text: string) {
  return text
    .replace(/\s*Kitchen \d+ min\./gi, "")
    .replace(
      /\s*Road [\d.]+ km, \d+ min from OpenRouteService on OpenStreetMap roads, not live traffic\./gi,
      "",
    )
    .replace(/\s*Expected delivery(?: uses scored ETA)? \d+ min\./gi, "")
    .replace(/\s*Road lookup was unavailable\./gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function shortGenieReply(text: string) {
  const raw = text.replace(/\{[\s\S]{60,}\}/g, "").replace(/\s+/g, " ").trim();
  if (!raw) return "";
  const hadProof = /Kitchen \d+ min|OpenRouteService|Road lookup was unavailable|Scored ETA \d+ min/i.test(
    raw,
  );
  const cleaned = stripDeliveryProof(raw);
  if (!cleaned) {
    return hadProof ? "The dish card holds the kitchen time, road, and delivery proof." : raw;
  }
  const withCard =
    hadProof && !/dish card/i.test(cleaned) ? `${cleaned} Proof is on the dish card.` : cleaned;
  if (withCard.length <= 220) return withCard;
  const sentences = withCard.match(/(?:[^.!?]|\.\d)+[.!?]+(?:\s|$)/g);
  if (sentences && sentences.length > 0) {
    const kept = sentences.slice(0, 2).join("").trim();
    if (kept.length >= 24) {
      return /cart|preview|yes|dish card|profile/i.test(kept) ? kept : `${kept} Details are on the dish card.`;
    }
  }
  return `${withCard.slice(0, 200).trim()}… Details are on the dish card.`;
}

function rawItemsFrom(source: unknown): Record<string, unknown>[] {
  const rec = asRecord(source);
  if (!rec) return [];
  const nested = asRecord(rec.cart) ?? rec;
  const list = Array.isArray(nested.items)
    ? nested.items
    : Array.isArray(rec.items)
      ? rec.items
      : [];
  return list.flatMap((row) => {
    const item = asRecord(row);
    return item ? [item] : [];
  });
}

function factsFromItem(
  item: Record<string, unknown> | null,
  extras: {
    restaurant?: string | null;
    mapProof?: ReturnType<typeof asMapProof>;
  },
): GenieDishFacts | null {
  if (!item && !extras.restaurant && !extras.mapProof) return null;
  const dish = asRecord(item?.dish);
  const name = asString(item?.name) ?? asString(dish?.name);
  const restaurant =
    asString(item?.restaurant_name) ??
    asString(asRecord(item?.restaurant)?.name) ??
    extras.restaurant ??
    null;
  const price = asNumber(item?.price) ?? asNumber(item?.unit_price) ?? asNumber(dish?.price);
  const quantity = asNumber(item?.quantity);
  const diet = asString(item?.veg_type) ?? asString(dish?.veg_type);
  const allergens = asStringList(item?.allergens) ?? asStringList(dish?.allergens);
  const proof = extras.mapProof;
  const kitchenMinutes =
    (proof && typeof proof.prep_minutes === "number" ? proof.prep_minutes : null) ??
    asNumber(item?.prep_minutes) ??
    asNumber(dish?.prep_minutes);
  const roadOk = Boolean(
    proof?.road_lookup_available && proof.road_km != null && proof.road_minutes != null,
  );
  const roadMinutes = roadOk ? proof?.road_minutes ?? null : null;
  const expectedDeliveryMinutes =
    proof && typeof proof.expected_delivery_minutes === "number"
      ? proof.expected_delivery_minutes
      : null;

  if (!name && !restaurant && price == null && !diet && allergens == null && kitchenMinutes == null) {
    return null;
  }

  return {
    name,
    restaurant,
    price,
    quantity,
    diet,
    allergens,
    kitchenMinutes,
    roadMinutes,
    expectedDeliveryMinutes,
  };
}

function factsFromPreview(preview: PreviewState | null): GenieDishFacts | null {
  if (!preview) return null;
  const rawItems = rawItemsFrom(preview.raw);
  const rawFirst = rawItems[0] ?? null;
  const normalized = preview.items[0];
  const merged: Record<string, unknown> | null = rawFirst
    ? { ...normalized, ...rawFirst }
    : normalized
      ? {
          name: normalized.name,
          restaurant_name: normalized.restaurant_name,
          price: normalized.price,
          quantity: normalized.quantity,
          veg_type: normalized.veg_type,
          allergens: normalized.allergens,
        }
      : null;
  const raw = asRecord(preview.raw);
  const proof = preview.map_proof ?? asMapProof(raw?.map_proof);
  return factsFromItem(merged, {
    restaurant: preview.restaurant_name ?? asString(raw?.restaurant_name),
    mapProof: proof,
  });
}

function factsFromCart(cart: CartState | null): GenieDishFacts | null {
  if (!cart || cart.items.length === 0) return null;
  const item = cart.items[0];
  return factsFromItem(
    {
      name: item.name,
      restaurant_name: item.restaurant_name,
      price: item.price,
      quantity: item.quantity,
      veg_type: item.veg_type,
      allergens: item.allergens,
    },
    {
      restaurant: item.restaurant_name ?? null,
      mapProof: cart.map_proof ?? null,
    },
  );
}

function factsFromTraces(traces: ToolTrace[]): GenieDishFacts | null {
  for (const trace of [...traces].reverse()) {
    const parsed = parseMaybeJson(trace.result);
    const rec = asRecord(parsed);
    if (!rec) continue;
    if (trace.name === "preview_order" || rec.confirmation_id || rec.map_proof) {
      const preview = normalizePreview(rec.preview ?? rec);
      const facts = factsFromPreview(preview);
      if (facts) return facts;
    }
    if (
      trace.name === "add_to_cart" ||
      trace.name === "view_cart" ||
      trace.name === "update_cart" ||
      rec.cart ||
      Array.isArray(rec.items)
    ) {
      const cart = normalizeCart(rec.cart ?? rec);
      const facts = factsFromCart(cart);
      if (facts) {
        const rawItems = rawItemsFrom(rec.cart ?? rec);
        if (rawItems[0]) {
          return (
            factsFromItem(rawItems[0], {
              restaurant: facts.restaurant,
              mapProof: cart.map_proof ?? null,
            }) ?? facts
          );
        }
        return facts;
      }
    }
  }
  return null;
}

function mergeFacts(primary: GenieDishFacts | null, fallback: GenieDishFacts | null): GenieDishFacts | null {
  if (!primary) return fallback;
  if (!fallback) return primary;
  return {
    name: primary.name ?? fallback.name,
    restaurant: primary.restaurant ?? fallback.restaurant,
    price: primary.price ?? fallback.price,
    quantity: primary.quantity ?? fallback.quantity,
    diet: primary.diet ?? fallback.diet,
    allergens: primary.allergens ?? fallback.allergens,
    kitchenMinutes: primary.kitchenMinutes ?? fallback.kitchenMinutes,
    roadMinutes: primary.roadMinutes ?? fallback.roadMinutes,
    expectedDeliveryMinutes: primary.expectedDeliveryMinutes ?? fallback.expectedDeliveryMinutes,
  };
}

function plannerIsAnswering(message: ChatMessage | undefined, healthPlanner: boolean) {
  if (healthPlanner) return true;
  if (!message) return false;
  if (message.fallback) return true;
  return Boolean(message.model && /planner|fallback/i.test(message.model));
}

export function ChatPanel({
  disabled,
  trackedOrder,
  onPreview,
  onAfterTurn,
  onUserMessage,
  onBusyChange,
  onGenieReply,
  onPhaseChange,
}: {
  disabled?: boolean;
  trackedOrder?: OrderState | null;
  onPreview?: (preview: PreviewState) => void;
  onAfterTurn?: (reply: string) => void | Promise<void>;
  onUserMessage?: (text: string) => void;
  onBusyChange?: (busy: boolean) => void;
  onGenieReply?: (text: string) => void;
  onPhaseChange?: (phase: "searching" | "cooking" | "plating") => void;
}) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [cartFacts, setCartFacts] = useState<GenieDishFacts | null>(null);
  const [healthPlanner, setHealthPlanner] = useState(false);
  const [usualPrompt, setUsualPrompt] = useState<string | null>(null);
  const [suggestionPrompts, setSuggestionPrompts] = useState<string[]>([]);
  const [liveOrder, setLiveOrder] = useState<{ id: string; status: string; total?: number } | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "hello",
      role: "genie",
      text: "Tell me the craving, the budget, and anything you cannot eat. I will bring a safe plate and wait for your Yes.",
    },
  ]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const dishRef = useRef<HTMLDivElement>(null);
  const yesRef = useRef<HTMLButtonElement>(null);
  const lastGenie = [...messages].reverse().find((message) => message.role === "genie" && message.text);
  const refused = Boolean(lastGenie && isRefusalReply(lastGenie.text));
  const traces = messages.flatMap((message) => message.traces ?? []);
  const dishFacts = refused
    ? null
    : mergeFacts(factsFromPreview(preview), mergeFacts(factsFromTraces(traces), cartFacts));
  const showDishCard = Boolean(dishFacts && !busy && !refused && (preview || cartFacts || traces.length > 0));
  const empty = messages.length <= 1 && !busy && !error;
  const plannerNote = plannerIsAnswering(lastGenie, healthPlanner);

  useEffect(() => {
    if (showDishCard && yesRef.current) {
      const log = yesRef.current.closest(".genie-log");
      if (log instanceof HTMLElement) {
        const logBox = log.getBoundingClientRect();
        const yesBox = yesRef.current.getBoundingClientRect();
        if (yesBox.bottom > logBox.bottom - 8 || yesBox.top < logBox.top + 8) {
          log.scrollTop += yesBox.bottom - logBox.bottom + 12;
        }
      } else {
        yesRef.current.scrollIntoView({ block: "center" });
      }
    } else {
      bottomRef.current?.scrollIntoView({ block: "end" });
    }
  }, [messages, busy, showDishCard]);

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  useEffect(() => {
    if (disabled) return;
    let cancelled = false;
    void api<{ usual?: { orderable?: boolean; restaurant_name?: string; items?: Array<{ quantity: number; name: string }> } | null }>(
      "/api/preferences",
    )
      .then((body) => {
        if (cancelled || !body.usual?.orderable) return;
        const line = (body.usual.items ?? []).map((item) => `${item.quantity}× ${item.name}`).join(", ");
        setUsualPrompt(line ? `Your usual: ${line}` : "Your usual");
      })
      .catch(() => {
        /* preference memory is optional on a fresh account */
      });
    void api<{ dishes?: Array<{ name: string; price: number }> }>("/api/suggestions")
      .then((body) => {
        if (cancelled) return;
        setSuggestionPrompts((body.dishes ?? []).slice(0, 3).map((dish) => `${dish.name} · ₹${dish.price}`));
      })
      .catch(() => {
        /* suggestions stay hidden if the catalogue lookup fails */
      });
    return () => {
      cancelled = true;
    };
  }, [disabled]);

  const shownOrder =
    liveOrder ??
    (trackedOrder?.id
      ? { id: trackedOrder.id, status: trackedOrder.status ?? "PLACED", total: trackedOrder.total }
      : null);

  useEffect(() => {
    if (!shownOrder?.id) return;
    const orderId = shownOrder.id;
    let closed = false;
    const apply = (status: string, total?: number) => {
      if (closed) return;
      setLiveOrder((current) =>
        current && current.id !== orderId
          ? current
          : { id: orderId, status, total: total ?? current?.total },
      );
    };
    const source = new EventSource(`/api/orders/${encodeURIComponent(orderId)}/events`, { withCredentials: true });
    source.onmessage = (event) => {
      if (event.data === "[DONE]") {
        source.close();
        return;
      }
      try {
        const payload = JSON.parse(event.data) as { type?: string; order?: { status?: string; total?: number } };
        if (payload.order?.status) apply(payload.order.status, payload.order.total);
      } catch {
        /* ignore a partial event */
      }
    };
    source.onerror = () => {
      source.close();
    };
    const timer = window.setInterval(() => {
      void api<{ order?: { status?: string; total?: number } }>(`/api/orders/${encodeURIComponent(orderId)}`)
        .then((body) => {
          if (body.order?.status) apply(body.order.status, body.order.total);
        })
        .catch(() => {
          /* the next poll retries */
        });
    }, 3000);
    return () => {
      closed = true;
      source.close();
      window.clearInterval(timer);
    };
  }, [shownOrder?.id]);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/health")
      .then(async (res) => {
        const body = (await res.json()) as { groq?: boolean; model?: string; fallback?: boolean };
        if (cancelled) return;
        const planner =
          body.groq === false ||
          body.fallback === true ||
          (typeof body.model === "string" && /planner|fallback/i.test(body.model));
        setHealthPlanner(planner);
      })
      .catch(() => {
        /* health is optional metadata */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    onUserMessage?.(message);
    setInput("");
    setBusy(true);
    onPhaseChange?.("searching");
    setError(null);
    setPreview(null);
    setCartFacts(null);
    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: message,
    };
    const genieId = `g-${Date.now()}`;
    let streamed = "";
    let latestPreview: PreviewState | null = null;
    setMessages((current) => [
      ...current,
      userMessage,
      { id: genieId, role: "genie", text: "", traces: [] },
    ]);

    try {
      await streamChat(message, {
        onText: (chunk) => {
          streamed += chunk;
          setMessages((current) =>
            current.map((item) =>
              item.id === genieId ? { ...item, text: `${item.text}${chunk}` } : item,
            ),
          );
        },
        onTrace: (trace) => {
          if (trace.name === "search_restaurants" || trace.name === "get_menu") {
            onPhaseChange?.("searching");
          }
          if (trace.name === "add_to_cart" || trace.name === "remove_from_cart" || trace.name === "update_cart") {
            onPhaseChange?.("cooking");
          }
          if (trace.name === "preview_order") {
            onPhaseChange?.("plating");
          }
          setMessages((current) =>
            current.map((item) => {
              if (item.id !== genieId) return item;
              const tracesForItem = [...(item.traces ?? [])];
              const index = tracesForItem.findIndex((entry) => entry.id === trace.id);
              if (index >= 0) tracesForItem[index] = { ...tracesForItem[index], ...trace };
              else tracesForItem.push(trace);
              return { ...item, traces: tracesForItem };
            }),
          );
          const parsed = parseMaybeJson(trace.result);
          const rec = asRecord(parsed);
          if (rec && (trace.name === "preview_order" || rec.confirmation_id || rec.map_proof)) {
            const next = normalizePreview(rec.preview ?? rec);
            if (next) {
              latestPreview = next;
              setPreview(next);
            }
          }
          if (rec && (rec.cart || Array.isArray(rec.items))) {
            const cart = normalizeCart(rec.cart ?? rec);
            const facts = factsFromCart(cart);
            if (facts) setCartFacts(facts);
          }
        },
        onPreview: (next) => {
          latestPreview = next;
          setPreview(next);
          onPhaseChange?.("plating");
        },
        onDone: (info) => {
          setMessages((current) =>
            current.map((item) =>
              item.id === genieId
                ? { ...item, model: info.model, fallback: info.fallback }
                : item,
            ),
          );
        },
      });
      const finished =
        streamed.trim() || "Genie finished this turn. Check the dish card and preview before Yes.";
      setMessages((current) =>
        current.map((item) =>
          item.id === genieId && !item.text ? { ...item, text: finished } : item,
        ),
      );
      if (isRefusalReply(finished)) {
        setPreview(null);
        setCartFacts(null);
      } else if (latestPreview) {
        setPreview(latestPreview);
      }
      onGenieReply?.(finished);
      const placedId = finished.match(/\b(ord_[a-z0-9]+)\b/i)?.[1];
      if (placedId && /is placed/i.test(finished)) {
        setLiveOrder({ id: placedId, status: "PLACED" });
      }
      setBusy(false);
      await onAfterTurn?.(finished);
    } catch (err) {
      const messageText = formatApiError(err, "POST /api/chat");
      setError(messageText);
      const fallback =
        "Genie chat is not reachable yet. You can still browse the menu, fill the cart, and preview from the table.";
      setMessages((current) =>
        current.map((item) => (item.id === genieId ? { ...item, text: fallback } : item)),
      );
      onGenieReply?.(fallback);
    } finally {
      setBusy(false);
    }
  }

  function confirmDish() {
    if (!preview) return;
    onPreview?.(preview);
  }

  const photoSrc = photoFailed ? null : PHOTOS[Math.min(photoIndex, PHOTOS.length - 1)];

  const shell: CSSProperties = {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    minHeight: "min(calc(100dvh - 12.5rem), 48rem)",
    maxHeight: "calc(100dvh - 11.5rem)",
    overflow: "hidden",
    borderRadius: "1.55rem",
    background: CREAM,
    color: BROWN,
    fontFamily: FONT,
    boxShadow: "0 22px 48px rgb(58 36 24 / 16%)",
  };

  const noteCard: CSSProperties = {
    margin: 0,
    padding: "0.8rem 0.95rem",
    borderRadius: "1.2rem",
    background: "rgb(246 239 228 / 90%)",
    color: BROWN,
    boxShadow: "0 10px 24px rgb(58 36 24 / 12%)",
    backdropFilter: "blur(10px)",
  };

  return (
    <section className="genie-screen" style={shell} aria-label="Genie">
      <style>{`
        .genie-screen, .genie-screen * { font-family: ${FONT}; }
        .genie-screen button, .genie-screen textarea, .genie-screen summary { min-height: 44px; }
        .genie-log { scrollbar-width: thin; }
        @media (max-width: 767px) {
          .genie-screen {
            min-height: 0 !important;
            height: calc(100dvh - 15.75rem) !important;
            max-height: calc(100dvh - 15.75rem) !important;
            border-radius: 1.15rem;
            padding-bottom: 0;
          }
          .genie-hero { min-height: 5.4rem !important; padding: 0.55rem 1rem 0.1rem !important; }
          .genie-hero h1 { font-size: 1.4rem !important; }
          .genie-hero p:last-child { display: none; }
          .genie-log { min-height: 6.5rem !important; padding-bottom: 0.85rem; }
          .genie-example { display: none; }
          .genie-composer { gap: 0.35rem !important; padding: 0.45rem 0.85rem 0.55rem !important; }
          .genie-composer {
            position: relative;
            border-top: 1px solid rgb(227 106 44 / 24%);
          }
          .genie-composer textarea { min-height: 44px !important; max-height: 4.4rem; }
          .genie-example { max-height: 4.4rem; overflow: auto; }
          .genie-dish-card dl { grid-template-columns: 1fr; }
        }
        @media (prefers-reduced-motion: reduce) {
          .genie-screen, .genie-screen * { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
        }
      `}</style>
      {photoSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoSrc}
          alt=""
          onError={() => {
            if (photoIndex < PHOTOS.length - 1) setPhotoIndex((current) => current + 1);
            else setPhotoFailed(true);
          }}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: "center 62%",
          }}
        />
      ) : (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            background: `linear-gradient(180deg, ${MUTED_SAFFRON} 0%, ${CREAM} 100%)`,
          }}
        />
      )}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgb(246 239 228 / 58%) 0%, rgb(246 239 228 / 42%) 28%, rgb(246 239 228 / 72%) 68%, rgb(246 239 228 / 92%) 100%)",
        }}
      />

      <div
        className="genie-hero"
        style={{
          position: "relative",
          zIndex: 1,
          minHeight: showDishCard ? "7.2rem" : "11.5rem",
          padding: "1.1rem 1.2rem 0.3rem",
        }}
      >
        <p
          style={{
            margin: 0,
            fontSize: "0.75rem",
            letterSpacing: "0.16em",
            textTransform: "uppercase",
            fontWeight: 600,
            color: TERRACOTTA,
          }}
        >
          Twiggy Genie
        </p>
        <h1
          style={{
            margin: "0.4rem 0 0",
            maxWidth: "18ch",
            fontSize: "clamp(2rem, 6.4vw, 3rem)",
            lineHeight: 1.05,
            fontWeight: 700,
            letterSpacing: "-0.035em",
            color: BROWN,
          }}
        >
          What should I bring to the table?
        </h1>
        {showDishCard ? null : (
          <p style={{ margin: "0.65rem 0 0", maxWidth: "28rem", color: BROWN, fontSize: "1rem" }}>
            A warm plate, checked against your table, then held until you say Yes.
          </p>
        )}
      </div>

      <div
        className="genie-log"
        style={{
          position: "relative",
          zIndex: 1,
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          padding: "0.35rem 1rem 0.85rem",
          display: "grid",
          alignContent: "start",
          gap: "0.8rem",
        }}
      >
        {disabled ? (
          <p role="status" style={noteCard}>
            Log in to talk with Genie and keep a cart. Ordering still works from the menu after you
            sign in.
          </p>
        ) : null}
        {empty && !disabled ? (
          <p role="status" style={noteCard}>
            The table is quiet. Send a craving. After a safe choice, the dish card will wait here
            for Yes.
          </p>
        ) : null}
        {empty && !disabled && (usualPrompt || suggestionPrompts.length > 0) ? (
          <div style={{ display: "grid", gap: "0.45rem" }}>
            {usualPrompt ? (
              <button
                type="button"
                onClick={() => void send("my usual")}
                disabled={busy}
                style={{
                  minHeight: 44,
                  textAlign: "left",
                  borderRadius: "1rem",
                  border: `1px solid color-mix(in srgb, ${SAFFRON} 28%, ${CREAM})`,
                  background: "rgb(246 239 228 / 92%)",
                  color: BROWN,
                  padding: "0.65rem 0.85rem",
                  cursor: busy ? "not-allowed" : "pointer",
                }}
              >
                {usualPrompt}
              </button>
            ) : null}
            {suggestionPrompts.map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => void send(`I want ${label.split(" · ")[0]}`)}
                disabled={busy}
                style={{
                  minHeight: 44,
                  textAlign: "left",
                  borderRadius: "1rem",
                  border: `1px solid color-mix(in srgb, ${TERRACOTTA} 22%, ${CREAM})`,
                  background: "rgb(255 250 243 / 92%)",
                  color: BROWN,
                  padding: "0.65rem 0.85rem",
                  cursor: busy ? "not-allowed" : "pointer",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}
        {shownOrder ? (
          <p role="status" style={{ ...noteCard, fontWeight: 600 }}>
            Order {shownOrder.id} is {shownOrder.status}. This line updates as the kitchen moves.
          </p>
        ) : null}
        {busy ? (
          <p role="status" style={{ ...noteCard, fontWeight: 600 }}>
            Genie is checking the kitchen, cart, and delivery proof…
          </p>
        ) : null}
        {plannerNote ? (
          <p role="status" style={{ ...noteCard, color: TERRACOTTA }}>
            The planner is answering.
          </p>
        ) : null}
        {refused && !busy ? (
          <p role="status" style={{ ...noteCard, fontWeight: 600 }}>
            Genie refused this request. The saved profile stayed in charge, and the cart was left
            unchanged. Ask for a dish that fits the profile, or update the profile.
          </p>
        ) : null}
        {error ? (
          <p role="alert" style={{ ...noteCard, fontWeight: 600, color: TERRACOTTA }}>
            {error} Chat did not finish. Retry the message, or use the menu.
          </p>
        ) : null}

        {messages.length === 0 ? (
          <p style={noteCard}>No table talk yet. Ask Genie for dinner when you are ready.</p>
        ) : (
          messages.map((message) => (
            <div
              key={message.id}
              style={{
                marginLeft: message.role === "user" ? "2.1rem" : 0,
                marginRight: message.role === "user" ? 0 : "1.1rem",
                borderRadius: "1.35rem",
                background:
                  message.role === "user"
                    ? "rgb(224 138 60 / 88%)"
                    : "rgb(246 239 228 / 92%)",
                color: BROWN,
                padding: "0.85rem 1rem 0.95rem",
                border:
                  message.role === "user"
                    ? "1px solid rgb(196 81 42 / 28%)"
                    : "1px solid rgb(246 239 228 / 70%)",
                boxShadow: "0 14px 30px rgb(58 36 24 / 16%)",
                backdropFilter: "blur(12px)",
              }}
            >
              <p
                style={{
                  margin: "0 0 0.28rem",
                  fontSize: "0.72rem",
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  fontWeight: 700,
                  color: message.role === "user" ? BROWN : TERRACOTTA,
                }}
              >
                {message.role === "user" ? "You" : "Genie"}
              </p>
              <p style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                {message.role === "genie"
                  ? shortGenieReply(message.text) || (busy ? "…" : "")
                  : message.text || (busy ? "…" : "")}
              </p>
              {message.traces ? <TraceReceipt traces={message.traces} /> : null}
              {message.role === "genie" && message.model ? (
                <p style={{ margin: "0.35rem 0 0", fontSize: "0.8125rem", color: TERRACOTTA }}>
                  {message.fallback || /planner|fallback/i.test(message.model)
                    ? `Planner fallback · ${message.model}`
                    : `Model · ${message.model}`}
                </p>
              ) : null}
            </div>
          ))
        )}

        {showDishCard && dishFacts ? (
          <div ref={dishRef}>
            <GenieDishCard
              facts={dishFacts}
              yesDisabled={disabled || busy || !preview}
              onYes={confirmDish}
              yesRef={yesRef}
            />
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      <div
        className="genie-composer"
        style={{
          position: "relative",
          zIndex: 2,
          flexShrink: 0,
          display: "grid",
          gap: "0.55rem",
          padding: "0.7rem 1rem 0.9rem",
          background: "rgb(246 239 228 / 94%)",
          borderTop: "1px solid rgb(227 106 44 / 18%)",
          backdropFilter: "blur(12px)",
        }}
      >
        <button
          type="button"
          className="genie-example"
          onClick={() => void send(EXAMPLE_PROMPT)}
          disabled={disabled || busy}
          style={{
            minHeight: 44,
            width: "100%",
            textAlign: "left",
            whiteSpace: "normal",
            borderRadius: "1rem",
            border: `1px solid color-mix(in srgb, ${SAFFRON} 28%, ${CREAM})`,
            background: "color-mix(in srgb, #E08A3C 16%, #F6EFE4)",
            color: BROWN,
            padding: "0.65rem 0.85rem",
            fontSize: "0.95rem",
            cursor: disabled || busy ? "not-allowed" : "pointer",
          }}
        >
          {EXAMPLE_PROMPT}
        </button>
        <form
          style={{ display: "grid", gap: "0.5rem" }}
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void send(input);
          }}
        >
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask for dinner, or type yes but make it two"
            disabled={disabled || busy}
            rows={3}
            style={{
              width: "100%",
              minHeight: 52,
              resize: "vertical",
              borderRadius: "0.95rem",
              border: `1px solid color-mix(in srgb, ${TERRACOTTA} 22%, ${CREAM})`,
              background: "#fffaf3",
              color: BROWN,
              padding: "0.7rem 0.8rem",
              fontSize: "1rem",
              fontFamily: FONT,
            }}
          />
          <button
            type="submit"
            disabled={disabled || busy || !input.trim()}
            style={{
              minHeight: 44,
              width: "100%",
              border: 0,
              borderRadius: 999,
              background: SAFFRON,
              color: CREAM,
              fontWeight: 700,
              fontSize: "1rem",
              cursor: disabled || busy || !input.trim() ? "not-allowed" : "pointer",
              opacity: disabled || busy || !input.trim() ? 0.55 : 1,
            }}
          >
            {disabled ? "Send to Genie" : busy ? "Genie is checking…" : "Send to Genie"}
          </button>
        </form>
      </div>
    </section>
  );
}
