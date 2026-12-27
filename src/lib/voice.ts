import { AppError } from "./errors";

const GROQ_TRANSCRIBE_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const PRIMARY_MODEL = "whisper-large-v3-turbo";
const FALLBACK_MODEL = "whisper-large-v3";
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

export const VOICE_UNAVAILABLE = "Voice input is unavailable.";

function usableGroqKey(raw: string | undefined): string | null {
  const key = raw?.trim() ?? "";
  if (!key) return null;
  if (key.length < 20 || /\s/.test(key) || /[^\x21-\x7E]/.test(key)) return null;
  return key;
}

function groqKey(): string | null {
  return usableGroqKey(process.env.GROQ_API_KEY) ?? usableGroqKey(process.env.GROq_API_KEY);
}

function safeErrorText(value: string): string {
  return value.replace(/Bearer\s+\S+/gi, "Bearer [redacted]").replace(/gsk_[A-Za-z0-9]+/g, "[redacted]");
}

async function transcribeOnce(
  key: string,
  bytes: ArrayBuffer,
  filename: string,
  mimeType: string,
  model: string,
): Promise<string | null> {
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: mimeType || "audio/webm" }), filename);
  form.append("model", model);

  const response = await fetch(GROQ_TRANSCRIBE_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key}` },
    body: form,
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as { text?: unknown };
  const text = typeof payload.text === "string" ? payload.text.trim() : "";
  return text || null;
}

export async function transcribeAudio(input: {
  bytes: ArrayBuffer;
  filename: string;
  mimeType: string;
}): Promise<string> {
  if (!input.bytes.byteLength) {
    throw new AppError(400, "Audio is required.", "invalid_audio");
  }
  if (input.bytes.byteLength > MAX_AUDIO_BYTES) {
    throw new AppError(400, "Audio is too long.", "invalid_audio");
  }

  const key = groqKey();
  if (!key) {
    throw new AppError(503, VOICE_UNAVAILABLE, "voice_unavailable");
  }

  try {
    const primary = await transcribeOnce(
      key,
      input.bytes,
      input.filename,
      input.mimeType,
      PRIMARY_MODEL,
    );
    if (primary) return primary;

    const fallback = await transcribeOnce(
      key,
      input.bytes,
      input.filename,
      input.mimeType,
      FALLBACK_MODEL,
    );
    if (fallback) return fallback;
  } catch (error) {
    const message = error instanceof Error ? safeErrorText(error.message) : "unknown";
    console.error("Whisper transcription failed.", message);
  }

  throw new AppError(502, VOICE_UNAVAILABLE, "voice_unavailable");
}

export function audioFilename(mimeType: string, fallback = "speech.webm"): string {
  const type = mimeType.toLowerCase();
  if (type.includes("wav")) return "speech.wav";
  if (type.includes("mpeg") || type.includes("mp3")) return "speech.mp3";
  if (type.includes("mp4") || type.includes("m4a")) return "speech.mp4";
  if (type.includes("ogg")) return "speech.ogg";
  if (type.includes("webm")) return "speech.webm";
  return fallback;
}
