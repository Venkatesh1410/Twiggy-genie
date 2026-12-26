import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { viewOrder } from "@/lib/commerce";
import { handleRoute } from "@/lib/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  await connection();
  return handleRoute(request, async () => {
    const user = await requireUser(request);
    const { id } = await context.params;
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (payload: unknown) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        };
        let last = "";
        const started = Date.now();
        try {
          while (Date.now() - started < 180000) {
            const order = await viewOrder(user, id);
            if (order.status !== last) {
              last = order.status;
              send({ type: "order", order });
            }
            if (order.status === "DELIVERED" || order.status === "CANCELLED") break;
            await new Promise((resolve) => setTimeout(resolve, 2000));
          }
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        } catch (error) {
          const message = error instanceof Error ? error.message : "Tracking failed.";
          send({ type: "error", error: message });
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
