import { callTool } from "@/lib/mcp";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const projectId = url.searchParams.get("projectId") ?? "";
  const query = url.searchParams.get("query") ?? "";
  if (!projectId || !query) return Response.json({ error: "projectId and query required" }, { status: 400 });
  const res = await callTool({ projectId }, "assets.search", { query, limit: 12 }, "user-search");
  return Response.json(res.data);
}
