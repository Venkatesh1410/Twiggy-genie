import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { userFromToken } from "./auth";
import { ensureReady } from "./db";
import { createTwiggyMcpServer } from "./mcp-server";

export function readBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

function unauthorized(): Response {
  return new Response(JSON.stringify({ error: "Authentication required.", code: "unauthorized" }), {
    status: 401,
    headers: {
      "content-type": "application/json",
      "www-authenticate": 'Bearer realm="twiggy-mcp"',
    },
  });
}

export async function handleMcpRequest(request: Request): Promise<Response> {
  if (request.method === "GET") {
    return new Response(JSON.stringify({ error: "Use POST /mcp with a bearer token.", code: "method_not_allowed" }), {
      status: 405,
      headers: {
        "content-type": "application/json",
        allow: "POST, DELETE",
      },
    });
  }

  await ensureReady();
  const user = await userFromToken(readBearerToken(request));
  if (!user) return unauthorized();

  const server = createTwiggyMcpServer(user);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  await server.connect(transport);
  return transport.handleRequest(request);
}
