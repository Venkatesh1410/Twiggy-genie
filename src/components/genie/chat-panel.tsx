"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { api, formatApiError, normalizeCart, normalizePreview, streamChat } from "@/components/genie/api";
import { GenieDishCard, type GenieDishFacts } from "@/components/genie/genie-dish-card";
import { type CartState, type ChatMessage, type OrderState, type PreviewState, type ToolTrace } from "@/components/genie/types";
import { asMapProof, osmProofUrl, type MapProof } from "@/lib/map-proof-types";
import { GenieMicButton, SpeakReplyButton, stopSpeaking } from "@/components/voice-controls";
import { GroupCartStrip } from "@/components/group-cart-strip";

const IVORY = "#F4EFE6";
const SAFFRON = "#E8A15A";
const SAFFRON_SOFT = "#F0C089";
const INK = "#241C17";
const MUTED = "#C9B8A6";
const DISPLAY = 'var(--font-fraunces, "Fraunces"), "Fraunces", ui-serif, Georgia, serif';
const SANS = 'var(--font-outfit, "Outfit"), "Outfit", ui-sans-serif, system-ui, sans-serif';
const GREETING = "I'm here. Tell me the city, the craving, or the budget.";
const GLASS = "rgb(244 239 230 / 10%)";
const GLASS_LINE = "rgb(244 239 230 / 16%)";

const TOOL_NAMES =
  /\b(?:search_restaurants|get_menu|add_to_cart|remove_from_cart|update_cart|view_cart|preview_order|place_order|track_order|cancel_order|get_preferences|set_preferences)\b/gi;

export function isRefusalReply(text: string) {
  return /I could not|I will not|I won't|I cannot (?:bring|add|serve|order|place|find|take|offer|send|use|include|switch)|I can't (?:bring|add|serve|order|place|find|take|offer|send|use|include|switch)|Nothing safe matched|cannot take orders|cannot add|on the user allergen list|is closed|not jain_friendly|could not place|could not add|could not find a safe|could not find a dish|could not find a restaurant|could not switch|saved profile|change your profile|order within the saved profile|Ask for a vegetarian dish|catalogue is (?:missing|empty|unavailable|not loaded|not ready)|catalogue (?:missing|unavailable|could not be loaded)|not in the (?:Twiggy Genie )?catalogue|not in the Twiggy Genie catalogue|no (?:dish|dishes|restaurant|restaurants|kitchen|kitchens) in the catalogue|catalogue has no|kitchens? (?:are|is) (?:missing|unavailable|not loaded)|order within the profile|Genie wants to help with a vegetarian dish|I (?:must|have to) refuse|isn't safe|is not safe|not safe for|does not fit|doesn't fit|I won't bring|I can't bring|I cannot bring|leave the cart (?:as|unchanged)|cart (?:stays|was left) unchanged|stays off the table|I have to say no|isn't on these menus|isn't a restaurant I can order from|outside food and this order|nahi mili|nahi ho paya|saved profile se alag|bahar hai/i.test(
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

function mapUrlFrom(proof: MapProof | null | undefined): string | null {
  if (!proof) return null;
  if (proof.osm_proof_url) return proof.osm_proof_url;
  if (proof.restaurant_pin && proof.user_pin) {
    return osmProofUrl(proof.restaurant_pin, proof.user_pin);
  }
  return null;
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

function stripDinerNoise(text: string) {
  return text
    .replace(/\s*The planner is answering\.?/gi, "")
    .replace(/\s*Planner fallback(?:\s*[·:.-]\s*[^\s.]+)?/gi, "")
    .replace(/\s*Model\s*[·:.-]\s*[^\s.]+/gi, "")
    .replace(TOOL_NAMES, "")
    .replace(/\b(?:restaurant|user)\s+pins?\b[:\s]*/gi, "")
    .replace(/\b-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}\b/g, "")
    .replace(/\b(?:lat|lng|latitude|longitude)\s*[:=]\s*-?\d+(?:\.\d+)?/gi, "")
    .replace(/https?:\/\/(?:www\.)?openstreetmap\.org\/\S+/gi, "")
    .replace(/\{[\s\S]{40,}\}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function shortGenieReply(text: string) {
  const raw = stripDinerNoise(text);
  if (!raw) return "";
  const hadProof = /Kitchen \d+ min|OpenRouteService|Road lookup was unavailable|Scored ETA \d+ min/i.test(
    raw,
  );
  const cleaned = stripDeliveryProof(raw);
  if (!cleaned) {
    return hadProof ? "The dish card holds the kitchen time, road, and delivery proof." : "";
  }
  const withCard =
    hadProof && !/dish card/i.test(cleaned) ? `${cleaned} Proof is on the dish card.` : cleaned;
  if (hadProof) {
    const first = withCard.match(/^[^.!?]+[.!?]/)?.[0]?.trim();
    if (first && first.length >= 18) {
      return /yes|dish card/i.test(first) ? first : `${first} Confirm with Yes on the dish card.`;
    }
  }
  if (withCard.length <= 160) return withCard;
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
    mapProof?: MapProof | null;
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
    osmProofUrl: mapUrlFrom(proof),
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
    osmProofUrl: primary.osmProofUrl ?? fallback.osmProofUrl,
  };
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
  incomingMessage,
  onIncomingConsumed,
}: {
  disabled?: boolean;
  trackedOrder?: OrderState | null;
  onPreview?: (preview: PreviewState) => void;
  onAfterTurn?: (reply: string) => void | Promise<void>;
  onUserMessage?: (text: string) => void;
  onBusyChange?: (busy: boolean) => void;
  onGenieReply?: (text: string) => void;
  onPhaseChange?: (phase: "searching" | "cooking" | "plating") => void;
  incomingMessage?: string | null;
  onIncomingConsumed?: () => void;
}) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [cartFacts, setCartFacts] = useState<GenieDishFacts | null>(null);
  const [usualPrompt, setUsualPrompt] = useState<string | null>(null);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [suggestionPrompts, setSuggestionPrompts] = useState<string[]>([]);
  const [liveOrder, setLiveOrder] = useState<{ id: string; status: string; total?: number } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "hello",
      role: "genie",
      text: GREETING,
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

  useEffect(() => {
    const keepYesVisible = () => {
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
    };
    keepYesVisible();
    window.addEventListener("resize", keepYesVisible);
    window.visualViewport?.addEventListener("resize", keepYesVisible);
    return () => {
      window.removeEventListener("resize", keepYesVisible);
      window.visualViewport?.removeEventListener("resize", keepYesVisible);
    };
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
    const text = incomingMessage?.trim();
    if (!text || busy || disabled) return;
    onIncomingConsumed?.();
    void send(text);
    // send reads the latest busy flag; the transcript should enter the same path as typed text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingMessage, busy, disabled]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    stopSpeaking();
    onUserMessage?.(message);
    setInput("");
    setBusy(true);
    setVoiceNote(null);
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
          if (info.profile_prompt && typeof info.profile_prompt === "object") {
            window.dispatchEvent(
              new CustomEvent("twiggy-profile-prompt", { detail: info.profile_prompt }),
            );
          }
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
      if (placedId && /is placed|place ho gaya/i.test(finished)) {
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

  const shell: CSSProperties = {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    minHeight: "min(calc(100dvh - 10.5rem), 52rem)",
    height: "calc(100dvh - 10.5rem)",
    maxHeight: "calc(100dvh - 9.5rem)",
    overflow: "hidden",
    borderRadius: "1.35rem",
    border: "1px solid rgb(244 239 230 / 16%)",
    background:
      "linear-gradient(180deg, rgb(36 28 23 / 34%) 0%, rgb(26 20 16 / 40%) 100%)",
    backdropFilter: "blur(20px) saturate(1.08)",
    WebkitBackdropFilter: "blur(20px) saturate(1.08)",
    color: IVORY,
    fontFamily: SANS,
    boxShadow: "0 24px 56px rgb(0 0 0 / 28%)",
  };

  const glassBox: CSSProperties = {
    background: GLASS,
    color: IVORY,
    border: `1px solid ${GLASS_LINE}`,
    boxShadow: "inset 0 1px 0 rgb(255 255 255 / 10%)",
    backdropFilter: "blur(18px)",
    WebkitBackdropFilter: "blur(18px)",
    fontFamily: SANS,
  };

  const noteCard: CSSProperties = {
    margin: 0,
    padding: "0.85rem 1rem",
    borderRadius: "1.15rem",
    ...glassBox,
  };

  const chipButton: CSSProperties = {
    minHeight: 44,
    textAlign: "left",
    borderRadius: "1.15rem",
    padding: "0.65rem 0.95rem",
    cursor: busy ? "not-allowed" : "pointer",
    ...glassBox,
  };

  return (
    <section className="genie-screen" style={shell} aria-label="Genie">
      <style>{`
        @import url("https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Outfit:wght@400;500;600&display=swap");
        .genie-screen, .genie-screen p, .genie-screen button, .genie-screen textarea, .genie-screen a, .genie-screen dd, .genie-screen dt, .genie-screen li {
          font-family: ${SANS};
        }
        .genie-screen h1, .genie-screen h2, .genie-greeting {
          font-family: ${DISPLAY};
        }
        .genie-screen button, .genie-screen textarea, .genie-screen a { min-height: 44px; }
        .genie-log { scrollbar-width: thin; scrollbar-color: rgb(244 239 230 / 22%) transparent; }
        .genie-composer { padding-bottom: max(0.85rem, env(safe-area-inset-bottom, 0px)); }
        .genie-composer textarea::placeholder { color: ${MUTED}; opacity: 1; }
        .genie-bubble { animation: genie-enter 180ms ease-out; }
        @keyframes genie-enter {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: none; }
        }
        @media (max-width: 767px) {
          .genie-screen {
            min-height: 0 !important;
            height: calc(100dvh - 13.25rem) !important;
            max-height: calc(100dvh - 13.25rem) !important;
            border-radius: 1.05rem;
          }
          .genie-hero { padding: 0.85rem 1rem 0.2rem !important; }
          .genie-hero h1 { font-size: 1.7rem !important; }
          .genie-log { min-height: 6.5rem !important; padding: 0.45rem 0.85rem 0.85rem !important; }
          .genie-composer { gap: 0.4rem !important; padding: 0.5rem 0.85rem max(0.65rem, env(safe-area-inset-bottom, 0px)) !important; }
          .genie-composer textarea { min-height: 44px !important; max-height: 5.2rem; }
          .genie-composer form { grid-template-columns: auto minmax(0, 1fr) auto auto !important; }
          .genie-dish-card img { height: 7.5rem !important; }
        }
        @media (min-width: 768px) {
          .genie-screen { max-width: 44rem; margin-inline: auto; width: 100%; }
        }
        @media (prefers-reduced-motion: reduce) {
          .genie-screen, .genie-screen * { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
        }
      `}</style>

      <div
        className="genie-hero"
        style={{
          position: "relative",
          zIndex: 1,
          flexShrink: 0,
          padding: "1.15rem 1.2rem 0.35rem",
        }}
      >
        <h1
          className="genie-greeting"
          style={{
            margin: 0,
            fontFamily: DISPLAY,
            fontSize: "clamp(1.7rem, 4.6vw, 2.35rem)",
            lineHeight: 1.12,
            fontWeight: 560,
            letterSpacing: "-0.03em",
            color: IVORY,
          }}
        >
          Genie
        </h1>
      </div>

      <div style={{ position: "relative", zIndex: 1, padding: "0.35rem 1.2rem 0.15rem" }}>
        <GroupCartStrip />
      </div>

      <div
        className="genie-log"
        style={{
          position: "relative",
          zIndex: 1,
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overscrollBehavior: "contain",
          padding: "0.45rem 1.05rem 0.9rem",
          display: "grid",
          alignContent: "start",
          gap: "0.75rem",
        }}
      >
        {disabled ? (
          <p role="status" style={noteCard}>
            Sign in to talk with Genie.
          </p>
        ) : null}
        {empty && !disabled && (usualPrompt || suggestionPrompts.length > 0) ? (
          <div style={{ display: "grid", gap: "0.45rem" }}>
            {usualPrompt ? (
              <button
                type="button"
                onClick={() => void send("my usual")}
                disabled={busy}
                style={chipButton}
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
                style={chipButton}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}
        {shownOrder ? (
          <p role="status" style={{ ...noteCard, fontWeight: 500 }}>
            Order {shownOrder.id} is {shownOrder.status}.
          </p>
        ) : null}
        {busy ? (
          <p role="status" style={{ ...noteCard, fontWeight: 500 }}>
            Checking the kitchen…
          </p>
        ) : null}
        {error ? (
          <p role="alert" style={{ ...noteCard, fontWeight: 500, color: SAFFRON_SOFT }}>
            {error}
          </p>
        ) : null}
        {voiceNote ? (
          <p role="status" style={{ ...noteCard, fontWeight: 500, color: SAFFRON_SOFT }}>
            {voiceNote}
          </p>
        ) : null}

        {messages.length === 0 ? (
          <p style={noteCard}>Ask Genie for dinner.</p>
        ) : (
          messages.map((message) => {
            const dinerText =
              message.role === "genie"
                ? shortGenieReply(message.text) || (busy && message.id !== "hello" ? "…" : "")
                : message.text || (busy ? "…" : "");
            if (message.role === "genie" && !dinerText && !busy) return null;
            const fromUser = message.role === "user";
            return (
              <div
                key={message.id}
                className="genie-bubble"
                style={{
                  marginLeft: fromUser ? "2.1rem" : 0,
                  marginRight: fromUser ? 0 : "1.1rem",
                  borderRadius: "1.25rem",
                  padding: "0.9rem 1.05rem 0.95rem",
                  ...glassBox,
                  background: fromUser ? "rgb(232 161 90 / 16%)" : GLASS,
                  border: fromUser ? "1px solid rgb(232 161 90 / 28%)" : `1px solid ${GLASS_LINE}`,
                }}
              >
                <p
                  className={message.id === "hello" ? "genie-greeting" : undefined}
                  style={{
                    margin: 0,
                    whiteSpace: "pre-wrap",
                    lineHeight: 1.5,
                    fontFamily: message.id === "hello" ? DISPLAY : SANS,
                    fontSize: message.id === "hello" ? "1.12rem" : "1rem",
                    color: IVORY,
                  }}
                >
                  {message.id === "hello" ? GREETING : dinerText}
                </p>
              </div>
            );
          })
        )}

        {showDishCard && dishFacts ? (
          <div ref={dishRef} className="genie-bubble">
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
          padding: "0.7rem 1.05rem 0.9rem",
          background: "rgb(26 20 16 / 72%)",
          borderTop: `1px solid ${GLASS_LINE}`,
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
        }}
      >
        <form
          style={{
            display: "grid",
            gridTemplateColumns: "auto minmax(0, 1fr) auto auto",
            gap: "0.5rem",
            alignItems: "end",
          }}
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void send(input);
          }}
        >
          <GenieMicButton
            disabled={disabled || busy}
            onTranscript={(text) => {
              setInput(text);
              setVoiceNote(null);
              void send(text);
            }}
            onUnavailable={(message) => setVoiceNote(message)}
          />
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="City, craving, or budget"
            disabled={disabled || busy}
            rows={1}
            style={{
              width: "100%",
              minHeight: 44,
              resize: "none",
              borderRadius: "1.15rem",
              border: `1px solid ${GLASS_LINE}`,
              background: GLASS,
              color: IVORY,
              padding: "0.7rem 0.9rem",
              fontSize: "1rem",
              fontFamily: SANS,
              backdropFilter: "blur(18px)",
              WebkitBackdropFilter: "blur(18px)",
            }}
          />
          <SpeakReplyButton
            text={lastGenie && lastGenie.id !== "hello" ? shortGenieReply(lastGenie.text) || lastGenie.text : ""}
            disabled={disabled || busy}
          />
          <button
            type="submit"
            disabled={disabled || busy || !input.trim()}
            style={{
              minHeight: 44,
              minWidth: 44,
              padding: "0 1.15rem",
              border: 0,
              borderRadius: 999,
              background: SAFFRON,
              color: INK,
              fontWeight: 600,
              fontSize: "0.98rem",
              fontFamily: SANS,
              cursor: disabled || busy || !input.trim() ? "not-allowed" : "pointer",
              opacity: disabled || busy || !input.trim() ? 0.55 : 1,
            }}
          >
            {busy ? "…" : "Send"}
          </button>
        </form>
      </div>
    </section>
  );
}
