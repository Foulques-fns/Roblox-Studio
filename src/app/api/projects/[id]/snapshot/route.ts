import { getProject, listAssets, listOps, listTestRuns, loadNodes, getStudioSession, countPendingStudioOps, listMessages } from "@/lib/store";
import type { ProjectSnapshot, SnapshotNode } from "@/lib/types";
import type { TreeNode } from "@/lib/analysis";
import { db } from "@/db";
import { nodes, studioOps } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

function buildTree(rows: TreeNode[]): SnapshotNode[] {
  const byParent = new Map<string | null, TreeNode[]>();
  for (const r of rows) {
    const arr = byParent.get(r.parentId) ?? [];
    arr.push(r);
    byParent.set(r.parentId, arr);
  }
  const srcIds = new Set<string>();
  const toSnap = (r: TreeNode): SnapshotNode => ({
    id: r.id,
    parentId: r.parentId,
    className: r.className,
    name: r.name,
    props: r.props,
    hasSource: srcIds.has(r.id),
    ord: 0,
    children: (byParent.get(r.id) ?? []).map(toSnap),
  });
  return (byParent.get(null) ?? []).map(toSnap);
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const project = await getProject(id);
  if (!project) return Response.json({ error: "not found" }, { status: 404 });

  const rows = await loadNodes(id);
  const srcRows = await db.select({ id: nodes.id, source: nodes.source }).from(nodes).where(eq(nodes.projectId, id));
  const srcSet = new Map(srcRows.map((r) => [r.id, r.source]));
  const withSources = rows.map((r) => r);

  const byParent = new Map<string | null, TreeNode[]>();
  for (const r of rows) {
    const arr = byParent.get(r.parentId) ?? [];
    arr.push(r);
    byParent.set(r.parentId, arr);
  }
  const toSnap = (r: TreeNode): SnapshotNode => ({
    id: r.id,
    parentId: r.parentId,
    className: r.className,
    name: r.name,
    props: r.props,
    hasSource: !!srcSet.get(r.id),
    ord: 0,
    children: (byParent.get(r.id) ?? []).map(toSnap),
  });
  const roots = (byParent.get(null) ?? []).map(toSnap);
  void buildTree;
  void withSources;

  // script list with paths
  const scriptList: { id: string; name: string; className: string; path: string; lines: number }[] = [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const r of rows) {
    if (!srcSet.get(r.id)) continue;
    const names: string[] = [r.name];
    let cur = r.parentId;
    let service = String((r.props as Record<string, unknown>).__service ?? "");
    while (cur) {
      const parent = byId.get(cur);
      if (!parent) break;
      names.unshift(parent.name);
      const svc = (parent.props as Record<string, unknown>).__service;
      if (svc) service = String(svc);
      cur = parent.parentId;
    }
    scriptList.push({
      id: r.id,
      name: r.name,
      className: r.className,
      path: (service ? service + "/" : "") + names.join("/"),
      lines: (srcSet.get(r.id) ?? "").split("\n").length,
    });
  }

  const [tests, assetRows, opRows, session, queued, msgRows, studioOpRows] = await Promise.all([
    listTestRuns(id),
    listAssets(id),
    listOps(id),
    getStudioSession(id),
    countPendingStudioOps(id),
    listMessages(id),
    db.select({ status: studioOps.status }).from(studioOps).where(eq(studioOps.projectId, id)),
  ]);
  const acked = studioOpRows.filter((o) => o.status === "done").length;
  const ackErrors = studioOpRows.filter((o) => o.status === "error").length;

  const parts = rows.filter((r) => ["Part", "SpawnLocation", "VehicleSeat"].includes(r.className)).length;
  const gui = rows.filter((r) => r.className.includes("Gui") || ["Frame", "TextLabel", "TextButton", "ImageLabel", "CanvasGroup", "UICorner", "UIStroke", "UIGradient", "UIListLayout", "UIPadding"].includes(r.className)).length;
  const scripts = rows.filter((r) => ["Script", "LocalScript", "ModuleScript"].includes(r.className)).length;

  const heartbeatAge = session?.lastHeartbeat ? Date.now() - new Date(session.lastHeartbeat).getTime() : Infinity;
  const studioStatus = heartbeatAge < 15000 ? session!.status : "disconnected";

  const snapshot: ProjectSnapshot = {
    project: {
      id: project.id,
      name: project.name,
      idea: project.idea,
      genre: project.genre,
      style: project.style,
      scale: project.scale,
      status: project.status,
      connectionKey: project.connectionKey,
      plan: project.plan && Array.isArray(project.plan) ? (project.plan as never) : [],
      report: project.report,
      createdAt: project.createdAt.toISOString(),
    },
    roots,
    scripts: scriptList,
    tests: tests.map((t) => ({ id: t.id, kind: t.kind, status: t.status, summary: t.summary, createdAt: t.createdAt.toISOString() })),
    assets: assetRows.map((a) => ({ id: a.id, query: a.query, assetId: a.assetId, name: a.name, assetType: a.assetType, creator: a.creator, verified: a.verified, used: a.used })),
    ops: opRows.map((o) => ({ id: o.id, phase: o.phase, tool: o.tool, status: o.status, createdAt: o.createdAt.toISOString() })),
    studio: {
      status: studioStatus,
      pluginVersion: session?.pluginVersion ?? null,
      placeName: session?.placeName ?? null,
      lastHeartbeat: session?.lastHeartbeat?.toISOString() ?? null,
      output: (session?.output as never) ?? [],
      acked,
      ackErrors,
      queued,
    },
    messages: msgRows.map((m) => ({ role: m.role, content: m.content, createdAt: m.createdAt.toISOString() })),
    counts: { nodes: rows.length, scripts, parts, gui, queuedForStudio: queued },
  };
  return Response.json(snapshot);
}
