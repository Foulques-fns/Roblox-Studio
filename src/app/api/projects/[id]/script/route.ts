import { db } from "@/db";
import { nodes } from "@/db/schema";
import { and, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const nodeId = new URL(req.url).searchParams.get("nodeId") ?? "";
  const rows = await db.select().from(nodes).where(and(eq(nodes.projectId, id), eq(nodes.id, nodeId))).limit(1);
  const row = rows[0];
  if (!row) return Response.json({ error: "node not found" }, { status: 404 });
  return Response.json({ id: row.id, name: row.name, className: row.className, source: row.source ?? "" });
}
