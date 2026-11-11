import { getStudioSession, countPendingStudioOps } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const projectId = url.searchParams.get("projectId") ?? "";
  if (!projectId) return Response.json({ error: "projectId required" }, { status: 400 });
  const session = await getStudioSession(projectId);
  const pending = await countPendingStudioOps(projectId);
  const age = session?.lastHeartbeat ? Date.now() - new Date(session.lastHeartbeat).getTime() : null;
  const status = age !== null && age < 15000 ? session!.status : "disconnected";
  return Response.json({
    status,
    pending,
    heartbeatAgeMs: age,
    pluginVersion: session?.pluginVersion ?? null,
    placeName: session?.placeName ?? null,
  });
}
