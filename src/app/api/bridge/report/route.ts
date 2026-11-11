// Studio bridge report endpoint: plugin acknowledges ops, streams Output lines,
// pushes hierarchy snapshots and heartbeats.
import { db } from "@/db";
import { projects } from "@/db/schema";
import { eq } from "drizzle-orm";
import { completeStudioOp, getStudioSession, setStudioSession } from "@/lib/store";

export const dynamic = "force-dynamic";

interface ReportBody {
  key?: string;
  opId?: string;
  status?: "done" | "error";
  result?: Record<string, unknown>;
  output?: { type: string; text: string; at: string }[];
  hierarchy?: unknown;
  statusText?: string;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as ReportBody | null;
  if (!body?.key) return Response.json({ error: "missing key" }, { status: 401 });
  const rows = await db.select().from(projects).where(eq(projects.connectionKey, body.key)).limit(1);
  const project = rows[0];
  if (!project) return Response.json({ error: "invalid key" }, { status: 403 });

  if (body.opId && body.status) {
    await completeStudioOp(body.opId, body.status === "done" ? "done" : "error", body.result ?? {});
  }

  // merge output ring buffer (cap 250 lines)
  if (body.output && body.output.length > 0) {
    const session = await getStudioSession(project.id);
    const prev = (session?.output as { type: string; text: string; at: string }[] | undefined) ?? [];
    const merged = [...prev, ...body.output].slice(-250);
    await setStudioSession(project.id, { output: merged, lastHeartbeat: new Date(), status: body.statusText ?? "connected" });
  } else {
    await setStudioSession(project.id, { lastHeartbeat: new Date(), status: body.statusText ?? (body.hierarchy ? "busy" : "connected") });
  }

  if (body.hierarchy) {
    await setStudioSession(project.id, { hierarchy: body.hierarchy, status: "connected" });
  }

  return Response.json({ ok: true });
}
