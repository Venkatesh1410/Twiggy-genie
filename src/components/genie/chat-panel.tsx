"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { formatApiError, streamChat } from "@/components/genie/api";
import { EXAMPLE_PROMPT, type ChatMessage, type PreviewState, type ToolTrace } from "@/components/genie/types";

function TraceReceipt({ traces }: { traces: ToolTrace[] }) {
  if (traces.length === 0) return null;
  return (
    <details className="mt-2 border-t border-[#A7793D]/25 pt-2 text-xs">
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

function shortGenieReply(text: string) {
  const cleaned = text
    .replace(/\{[\s\S]{60,}\}/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return text.trim();
  const sentences = cleaned.match(/[^.!?]+[.!?]+(?:\s|$)/g) ?? [];
  const proof = sentences.filter((sentence) =>
    /Kitchen \d+ min|Road \d|Expected delivery|Scored ETA|Road lookup was unavailable/i.test(sentence),
  );
  if (proof.length > 0) {
    const lead = sentences.find((sentence) => !proof.includes(sentence))?.trim() ?? "";
    const yes = sentences.find((sentence) => /\byes\b/i.test(sentence) && !proof.includes(sentence))?.trim() ?? "";
    return [lead, ...proof.map((sentence) => sentence.trim()), yes && yes !== lead ? yes : ""]
      .filter(Boolean)
      .join(" ");
  }
  if (cleaned.length <= 180) return cleaned;
  if (sentences.length > 0) {
    const kept = sentences.slice(0, 2).join("").trim();
    if (kept.length >= 24) {
      return /cart|preview|yes/i.test(kept) ? kept : `${kept} Details are in the cart.`;
    }
  }
  return `${cleaned.slice(0, 168).trim()}… Details are in the cart.`;
}

export function ChatPanel({
  disabled,
  onPreview,
  onAfterTurn,
  onUserMessage,
}: {
  disabled?: boolean;
  onPreview?: (preview: PreviewState) => void;
  onAfterTurn?: () => void;
  onUserMessage?: (text: string) => void;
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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, busy]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    onUserMessage?.(message);
    setInput("");
    setBusy(true);
    setError(null);
    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: message,
    };
    const genieId = `g-${Date.now()}`;
    setMessages((current) => [
      ...current,
      userMessage,
      { id: genieId, role: "genie", text: "", traces: [] },
    ]);

    try {
      await streamChat(message, {
        onText: (chunk) => {
          setMessages((current) =>
            current.map((item) =>
              item.id === genieId ? { ...item, text: `${item.text}${chunk}` } : item,
            ),
          );
        },
        onTrace: (trace) => {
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
        onPreview,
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
      setMessages((current) =>
        current.map((item) =>
          item.id === genieId && !item.text
            ? { ...item, text: "Genie finished this turn. Check the cart and preview before Yes." }
            : item,
        ),
      );
      onAfterTurn?.();
    } catch (err) {
      const messageText = formatApiError(err, "POST /api/chat");
      setError(messageText);
      setMessages((current) =>
        current.map((item) =>
          item.id === genieId
            ? {
                ...item,
                text: "Genie chat is not reachable yet. You can still browse the menu, fill the cart, and preview from the table.",
              }
            : item,
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="twiggy-panel flex h-full min-h-[22rem] flex-col">
      <CardHeader>
        <p className="twiggy-kicker">Table service</p>
        <CardTitle className="font-heading text-3xl">Genie at your table</CardTitle>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-4">
        {disabled ? (
          <p className="text-sm">Log in to talk with Genie and keep a cart. Ordering still works from the menu after you sign in.</p>
        ) : null}
        {busy ? (
          <p className="text-sm" role="status">
            Genie is checking the kitchen, cart, and delivery proof…
          </p>
        ) : null}
        {error ? (
          <p className="twiggy-alert px-3 py-2 text-sm" role="alert">
            {error}
          </p>
        ) : null}
        <ScrollArea className="twiggy-chat-log h-56 min-h-0 flex-1 p-3 md:h-72">
          <div className="grid gap-3 pr-2">
            {messages.map((message) => (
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
            ))}
            <div ref={bottomRef} />
          </div>
        </ScrollArea>
        <Button
          type="button"
          variant="secondary"
          className="h-auto whitespace-normal py-2 text-left"
          onClick={() => send(EXAMPLE_PROMPT)}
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
