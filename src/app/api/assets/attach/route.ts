import { callTool } from "@/lib/mcp";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { projectId?: string; assetRowId?: string } | null;
  if (!body?.projectId || !body?.assetRowId) return Response.json({ error: "projectId and assetRowId required" }, { status: 400 });
  const res = await callTool({ projectId: body.projectId }, "assets.attach", { assetRowId: body.assetRowId }, "user-attach");
  return Response.json(res.data, { status: res.ok ? 200 : 409 });
}
