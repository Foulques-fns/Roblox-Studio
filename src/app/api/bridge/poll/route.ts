// Studio bridge long-poll: the Roblox plugin calls this on loop.
// Authenticated by the project's connection key. Returns pending ops as a batch.
import { db } from "@/db";
import { projects } from "@/db/schema";
import { eq } from "drizzle-orm";
import { pendingStudioOps, setStudioSession } from "@/lib/store";
import { dbBatchRunning } from "@/lib/bridge";
import { rateLimitOrThrow } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: Request) {
  const limited = rateLimitOrThrow(req, "bridge-poll", 240);
  if (limited) return limited;
  const url = new URL(req.url);
  const key = url.searchParams.get("key") ?? "";
  const placeName = url.searchParams.get("place") ?? undefined;
  const version = url.searchParams.get("version") ?? undefined;
  if (!key) return Response.json({ error: "missing key" }, { status: 401 });

  const rows = await db.select().from(projects).where(eq(projects.connectionKey, key)).limit(1);
  const project = rows[0];
  if (!project) return Response.json({ error: "invalid key" }, { status: 403 });

  await setStudioSession(project.id, {
    status: "connected",
    pluginVersion: version,
    placeName,
    lastHeartbeat: new Date(),
  });

  // Long-poll up to ~22s for pending ops
  const deadline = Date.now() + 22000;
  for (;;) {
    const pending = await pendingStudioOps(project.id, 30);
    if (pending.length > 0) {
      const marked = await dbBatchRunning(pending.map((p) => p.id));
      void marked;
      return Response.json({
        ok: true,
        project: { id: project.id, name: project.name },
        ops: pending.map((p) => ({ id: p.id, payload: p.payload })),
      });
    }
    if (Date.now() > deadline) {
      return Response.json({ ok: true, project: { id: project.id, name: project.name }, ops: [] });
    }
    await new Promise((r) => setTimeout(r, 700));
  }
}
