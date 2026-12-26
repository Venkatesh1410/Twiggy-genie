"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { formatApiError, streamChat } from "@/components/genie/api";
import { EXAMPLE_PROMPT, type ChatMessage, type PreviewState, type ToolTrace } from "@/components/genie/types";

export function isRefusalReply(text: string) {
  return /I could not|I will not|Nothing safe matched|cannot take orders|cannot add|on the user allergen list|is closed|not jain_friendly|could not place|could not add|could not find a safe|could not find a dish|could not find a restaurant|could not switch|saved profile|change your profile|order within the saved profile|Ask for a vegetarian dish/i.test(
    text,
  );
}

function TraceReceipt({ traces }: { traces: ToolTrace[] }) {
  if (traces.length === 0) return null;
  return (
    <details className="mt-2 border-t border-[#E0B15A]/25 pt-2 text-xs">
      <summary className="cursor-pointer font-medium tracking-wide">What Genie checked</summary>
      <ol className="mt-2 grid gap-2">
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
    return hadProof ? "The dish card holds the kitchen time, road, and OpenStreetMap proof." : raw;
  }
  const withCard =
    hadProof && !/dish card/i.test(cleaned)
      ? `${cleaned} Proof is on the dish card.`
      : cleaned;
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

export function ChatPanel({
  disabled,
  onPreview,
  onAfterTurn,
  onUserMessage,
  onBusyChange,
  onGenieReply,
  onPhaseChange,
}: {
  disabled?: boolean;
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
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "hello",
      role: "genie",
      text: "Namaste. Tell me the craving, budget, and anything you cannot eat. I will show the cart and wait for your Yes.",
    },
  ]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastGenie = [...messages].reverse().find((message) => message.role === "genie" && message.text);
  const refused = Boolean(lastGenie && isRefusalReply(lastGenie.text));

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, busy]);

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    onUserMessage?.(message);
    setInput("");
    setBusy(true);
    onPhaseChange?.("searching");
    setError(null);
    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: message,
    };
    const genieId = `g-${Date.now()}`;
    let streamed = "";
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
              const traces = [...(item.traces ?? [])];
              const index = traces.findIndex((entry) => entry.id === trace.id);
              if (index >= 0) traces[index] = { ...traces[index], ...trace };
              else traces.push(trace);
              return { ...item, traces };
            }),
          );
        },
        onPreview: (preview) => {
          onPhaseChange?.("plating");
          onPreview?.(preview);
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
      onGenieReply?.(finished);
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

  return (
    <Card className="twiggy-panel flex h-full min-h-[22rem] flex-col">
      <CardHeader>
        <p className="twiggy-kicker">Genie chat</p>
        <CardTitle className="text-3xl font-bold tracking-tight text-white">Ask for dinner</CardTitle>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-4">
        {disabled ? (
          <p className="text-sm text-muted-foreground">
            Log in to talk with Genie and keep a cart. Ordering still works from the menu after you
            sign in.
          </p>
        ) : null}
        {!disabled && messages.length <= 1 && !busy && !error ? (
          <p className="text-sm text-muted-foreground">
            Tap the example prompt to send it in one go, or type a craving. The dish card holds the
            proof after a plate is chosen.
          </p>
        ) : null}
        {busy ? (
          <p className="text-sm" role="status">
            Genie is checking the kitchen, cart, and delivery proof…
          </p>
        ) : null}
        {refused && !busy ? (
          <p className="twiggy-alert px-3 py-2 text-sm" role="status">
            Genie refused this request. The saved profile stayed in charge, and the cart was left
            unchanged. Ask for a dish that fits the profile, or update the profile.
          </p>
        ) : null}
        {error ? (
          <p className="twiggy-alert px-3 py-2 text-sm" role="alert">
            {error} Chat did not finish. Retry the message, or use the menu.
          </p>
        ) : null}
        <ScrollArea className="twiggy-chat-log h-56 min-h-0 flex-1 p-3 md:h-72">
          <div className="grid gap-3 pr-2">
            {messages.length === 0 ? (
              <p className="text-sm text-muted-foreground">No table talk yet. Ask Genie for dinner when you are ready.</p>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={
                    message.role === "user" ? "twiggy-bubble-user" : "twiggy-bubble-genie"
                  }
                >
                  <p className="whitespace-pre-wrap">
                    {message.role === "genie"
                      ? shortGenieReply(message.text) || (busy ? "…" : "")
                      : message.text || (busy ? "…" : "")}
                  </p>
                  {message.traces ? <TraceReceipt traces={message.traces} /> : null}
                  {message.role === "genie" && message.model ? (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {message.fallback
                        ? `Planner fallback · ${message.model}`
                        : `Model · ${message.model}`}
                    </p>
                  ) : null}
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>
        </ScrollArea>
        <Button
          type="button"
          variant="secondary"
          className="twiggy-example-prompt h-auto whitespace-normal py-2 text-left"
          onClick={() => void send(EXAMPLE_PROMPT)}
          disabled={disabled || busy}
        >
          {EXAMPLE_PROMPT}
        </Button>
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void send(input);
          }}
        >
          <Textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask for dinner, or type yes but make it two"
            disabled={disabled || busy}
            rows={3}
          />
          <Button type="submit" disabled={disabled || busy || !input.trim()} className="h-11">
            {disabled ? "Send to Genie" : busy ? "Genie is checking…" : "Send to Genie"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
