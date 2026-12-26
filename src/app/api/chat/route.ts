import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { runGenieTurn } from "@/lib/genie";
import { llmEnabled } from "@/lib/genie-llm";
import { handleRoute, readJson } from "@/lib/http";

export async function POST(request: Request) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    if (!llmEnabled()) {
      console.warn("Groq is missing or unusable; Genie will use the deterministic planner.");
    }
    const body = await readJson(request);
    const message = String(body.message ?? body.text ?? "").trim();
    if (!message) {
      throw new AppError(400, "message is required.", "invalid_message");
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (payload: unknown) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        };
        try {
          await runGenieTurn({
            user,
            message,
            emit: (event) => send(event),
          });
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        } catch (error) {
          const messageText = error instanceof Error ? error.message : "Genie failed.";
          send({ type: "error", error: messageText });
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
      },
    });
  });
}
