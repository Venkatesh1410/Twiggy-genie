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
    <ol className="mt-2 grid gap-2 rounded-lg bg-muted/70 p-2 text-xs">
      {traces.map((trace) => (
        <li key={`${trace.id}-${trace.status}`}>
          <details>
            <summary className="cursor-pointer font-medium">
              Tool · {trace.name} · {trace.status}
              {typeof trace.result === "string" ? ` · ${trace.result}` : ""}
            </summary>
            {trace.args ? (
              <pre className="mt-1 overflow-x-auto whitespace-pre-wrap font-mono">
                {JSON.stringify(trace.args, null, 2)}
              </pre>
            ) : null}
            {trace.result && typeof trace.result !== "string" ? (
              <pre className="mt-1 overflow-x-auto whitespace-pre-wrap font-mono">
                {JSON.stringify(trace.result, null, 2)}
              </pre>
            ) : null}
          </details>
        </li>
      ))}
    </ol>
  );
}

export function ChatPanel({
  disabled,
  onPreview,
  onAfterTurn,
}: {
  disabled?: boolean;
  onPreview?: (preview: PreviewState) => void;
  onAfterTurn?: () => void;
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
    <Card className="flex h-full min-h-[22rem] flex-col bg-card/95 shadow-lg backdrop-blur-sm">
      <CardHeader>
        <CardTitle>Genie at your table</CardTitle>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
        {disabled ? (
          <p className="text-sm text-muted-foreground">Log in to talk with Genie and keep a cart.</p>
        ) : null}
        {error ? (
          <p className="rounded-md bg-destructive/10 px-2 py-1.5 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <ScrollArea className="h-56 min-h-0 flex-1 rounded-lg border bg-background/70 p-2 md:h-72">
          <div className="grid gap-3 pr-2">
            {messages.map((message) => (
              <div
                key={message.id}
                className={
                  message.role === "user"
                    ? "ml-6 rounded-lg bg-primary/15 px-3 py-2 text-sm"
                    : "mr-4 rounded-lg bg-muted px-3 py-2 text-sm"
                }
              >
                <p className="whitespace-pre-wrap">{message.text || (busy ? "…" : "")}</p>
                {message.traces ? <TraceReceipt traces={message.traces} /> : null}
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
          <Button type="submit" disabled={disabled || busy || !input.trim()} className="h-10">
            {busy ? "Genie is checking…" : "Send to Genie"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
