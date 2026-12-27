import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { handleRoute, json } from "@/lib/http";
import { audioFilename, transcribeAudio, VOICE_UNAVAILABLE } from "@/lib/voice";

export async function POST(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    await requireUser(request);

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new AppError(400, "Audio file is required.", "invalid_audio");
    }

    const file = form.get("file") ?? form.get("audio");
    if (!(file instanceof Blob) || file.size === 0) {
      throw new AppError(400, "Audio file is required.", "invalid_audio");
    }

    const mimeType = file.type || "audio/webm";
    const filename =
      file instanceof File && file.name.trim() ? file.name.trim() : audioFilename(mimeType);
    const bytes = await file.arrayBuffer();

    try {
      const text = await transcribeAudio({ bytes, filename, mimeType });
      return json({ text });
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(502, VOICE_UNAVAILABLE, "voice_unavailable");
    }
  });
}
