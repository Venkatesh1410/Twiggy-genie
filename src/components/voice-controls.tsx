"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { getStoredToken } from "@/components/genie/api";

const IVORY = "#F4EFE6";
const SAFFRON = "#E8A15A";
const INK = "#241C17";
const MUTED = "#C9B8A6";
const GLASS = "rgb(244 239 230 / 10%)";
const GLASS_LINE = "rgb(244 239 230 / 16%)";
const SANS = 'var(--font-outfit, "Outfit"), "Outfit", ui-sans-serif, system-ui, sans-serif';
const UNAVAILABLE = "Voice input is unavailable. You can still type your order.";

const tap: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
  touchAction: "manipulation",
};

const glassButton: CSSProperties = {
  ...tap,
  borderRadius: 999,
  border: `1px solid ${GLASS_LINE}`,
  background: GLASS,
  color: IVORY,
  fontFamily: SANS,
  fontWeight: 600,
  fontSize: "0.92rem",
  padding: "0 0.85rem",
  backdropFilter: "blur(18px)",
  WebkitBackdropFilter: "blur(18px)",
  boxShadow: "inset 0 1px 0 rgb(255 255 255 / 10%)",
};

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

async function transcribeBlob(blob: Blob): Promise<string> {
  const form = new FormData();
  const filename = blob.type.includes("mp4") ? "speech.mp4" : blob.type.includes("ogg") ? "speech.ogg" : "speech.webm";
  form.append("file", blob, filename);

  const headers = new Headers();
  const token = getStoredToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch("/api/voice/transcribe", {
    method: "POST",
    headers,
    credentials: "include",
    body: form,
  });

  const payload = (await response.json().catch(() => null)) as { text?: unknown; error?: unknown } | null;
  const text = typeof payload?.text === "string" ? payload.text.trim() : "";
  if (!response.ok || !text) {
    throw new Error(UNAVAILABLE);
  }
  return text;
}

export function stopSpeaking() {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
}

export function speakText(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  const spoken = text.trim();
  if (!spoken) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(spoken);
  utterance.lang = /[?]|\b(hai|karo|haan|kya|mein)\b/i.test(spoken) ? "hi-IN" : "en-IN";
  utterance.rate = 1;
  window.speechSynthesis.speak(utterance);
}

function useRecorder(options: {
  disabled?: boolean;
  onTranscript: (text: string) => void;
  onUnavailable?: (message: string) => void;
}) {
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  function cleanupStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      mediaRef.current?.stop();
      cleanupStream();
    };
  }, []);

  async function finish(blob: Blob) {
    setBusy(true);
    try {
      const text = await transcribeBlob(blob);
      options.onTranscript(text);
    } catch {
      options.onUnavailable?.(UNAVAILABLE);
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    if (options.disabled || busy || recording) return;
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      options.onUnavailable?.(UNAVAILABLE);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        cleanupStream();
        setRecording(false);
        if (blob.size === 0) {
          options.onUnavailable?.(UNAVAILABLE);
          return;
        }
        void finish(blob);
      };
      mediaRef.current = recorder;
      recorder.start();
      setRecording(true);
      timerRef.current = window.setTimeout(() => {
        if (mediaRef.current?.state === "recording") mediaRef.current.stop();
      }, 15000);
    } catch {
      cleanupStream();
      setRecording(false);
      options.onUnavailable?.(UNAVAILABLE);
    }
  }

  function stop() {
    if (mediaRef.current?.state === "recording") {
      mediaRef.current.stop();
    }
  }

  return { recording, busy, start, stop };
}

export function HomeMicButton({
  disabled,
  onTranscript,
  onUnavailable,
}: {
  disabled?: boolean;
  onTranscript: (text: string) => void;
  onUnavailable?: (message: string) => void;
}) {
  const recorder = useRecorder({ disabled, onTranscript, onUnavailable });
  const label = recorder.recording ? "Stop" : recorder.busy ? "…" : "Mic";
  return (
    <button
      type="button"
      aria-label={recorder.recording ? "Stop voice input" : "Start voice input"}
      disabled={disabled || recorder.busy}
      onClick={() => {
        if (recorder.recording) recorder.stop();
        else void recorder.start();
      }}
      style={{
        ...glassButton,
        background: recorder.recording ? SAFFRON : GLASS,
        color: recorder.recording ? INK : IVORY,
        cursor: disabled || recorder.busy ? "not-allowed" : "pointer",
        opacity: disabled || recorder.busy ? 0.55 : 1,
      }}
    >
      {label}
    </button>
  );
}

export function GenieMicButton({
  disabled,
  onTranscript,
  onUnavailable,
}: {
  disabled?: boolean;
  onTranscript: (text: string) => void;
  onUnavailable?: (message: string) => void;
}) {
  return <HomeMicButton disabled={disabled} onTranscript={onTranscript} onUnavailable={onUnavailable} />;
}

export function SpeakReplyButton({
  text,
  disabled,
}: {
  text?: string | null;
  disabled?: boolean;
}) {
  const [speaking, setSpeaking] = useState(false);
  const canSpeak = Boolean(text?.trim()) && typeof window !== "undefined" && Boolean(window.speechSynthesis);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  return (
    <button
      type="button"
      aria-label={speaking ? "Stop reading the latest reply" : "Read the latest Genie reply"}
      disabled={disabled || !text?.trim()}
      onClick={() => {
        if (!text?.trim()) return;
        if (speaking) {
          stopSpeaking();
          setSpeaking(false);
          return;
        }
        if (!canSpeak && typeof window !== "undefined" && !window.speechSynthesis) return;
        speakText(text);
        setSpeaking(true);
        window.setTimeout(() => setSpeaking(false), Math.min(20000, Math.max(2500, text.length * 60)));
      }}
      style={{
        ...glassButton,
        color: text?.trim() ? IVORY : MUTED,
        cursor: disabled || !text?.trim() ? "not-allowed" : "pointer",
        opacity: disabled || !text?.trim() ? 0.55 : 1,
      }}
    >
      {speaking ? "Stop" : "Speak"}
    </button>
  );
}
