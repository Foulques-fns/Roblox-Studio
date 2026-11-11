// Official-protocol MCP endpoint (JSON-RPC 2.0 over HTTP, MCP 2024-11-05 shape).
// External MCP clients (Claude, Cursor, custom agents) can drive the studio
// through the exact same real tool registry the built-in AI uses.
import { mcpToolList, callTool } from "@/lib/mcp";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { eq } from "drizzle-orm";
import { rateLimitOrThrow } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

const SERVER_INFO = {
  name: "roblox-ai-studio-mcp",
  version: "1.0.0",
  vendor: "ROBLOX AI STUDIO",
};

export async function GET() {
  return Response.json({
    ...SERVER_INFO,
    protocol: "2024-11-05",
    transport: "http-jsonrpc",
    tools: mcpToolList().map((t) => t.name),
    note: "POST JSON-RPC: initialize, tools/list, tools/call. Provide projectId via x-project-id header.",
  });
}

interface RpcBody {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export async function POST(req: Request) {
  const limited = rateLimitOrThrow(req, "mcp", 60);
  if (limited) return limited;
  const body = (await req.json().catch(() => null)) as RpcBody | null;
  if (!body || !body.method) {
    return rpcError(body?.id ?? null, -32600, "Invalid Request");
  }
  const id = body.id ?? null;
  switch (body.method) {
    case "initialize":
      return rpcResult(id, {
        protocolVersion: "2024-11-05",
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
      });
    case "notifications/initialized":
    case "initialized":
      return new Response(null, { status: 202 });
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, { tools: mcpToolList() });
    case "tools/call": {
      const params = body.params as { name?: string; arguments?: Record<string, unknown> };
      const name = params?.name ?? "";
      const args = { ...(params?.arguments ?? {}) };
      // Security: tools/call requires an explicit, valid project identifier.
      // No silent cross-project fallbacks.
      const projectId = req.headers.get("x-project-id") ?? String(args.projectId ?? "");
      delete args.projectId;
      if (!projectId) {
        return rpcError(id, -32001, "x-project-id header required");
      }
      const owned = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).limit(1);
      if (owned.length === 0) {
        return rpcError(id, -32001, "unknown project id");
      }
      const res = await callTool({ projectId }, name, args, "mcp");
      return rpcResult(id, {
        content: [{ type: "text", text: JSON.stringify(res.data, null, 2) }],
        isError: !res.ok,
      });
    }
    default:
      return rpcError(id, -32601, `Method not found: ${body.method}`);
  }
}

function rpcResult(id: string | number | null, result: unknown) {
  return Response.json({ jsonrpc: "2.0", id, result });
}

function rpcError(id: string | number | null, code: number, message: string) {
  return Response.json({ jsonrpc: "2.0", id, error: { code, message } });
}
