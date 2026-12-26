import { connection } from "next/server";
import { handleMcpRequest } from "@/lib/mcp-http";

async function handle(request: Request) {
  return handleMcpRequest(request);
}

export async function GET(request: Request) {
  await connection();
  return handle(request);
}

export async function POST(request: Request) {
  await connection();
  return handle(request);
}

export async function DELETE(request: Request) {
  await connection();
  return handle(request);
}
