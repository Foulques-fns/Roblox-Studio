import { db } from "@/db";
import { nodes, ops, projects, studioOps, studioSessions, testRuns, assets as assetsTable, messages } from "@/db/schema";
import { and, asc, eq, desc } from "drizzle-orm";
import type { NodeSpec, PlanTask, StreamEvent } from "@/lib/types2";
import type { ScriptRecord, TreeNode } from "@/lib/analysis";

const uid = () => crypto.randomUUID();

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

export async function createProject(input: { name: string; idea: string; genre: string; style: string; scale: string; plan: PlanTask[] }) {
  const id = uid();
  const connectionKey = "AIS-" + crypto.randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase();
  await db.insert(projects).values({
    id,
    name: input.name,
    idea: input.idea,
    genre: input.genre,
    style: input.style,
    scale: input.scale,
    status: "building",
    plan: input.plan,
    connectionKey,
  });
  return { id, connectionKey };
}

export async function touchProject(projectId: string, patch: Partial<{ status: string; plan: PlanTask[]; report: unknown; name: string; updatedAt: Date }>) {
  await db.update(projects).set({ ...patch, updatedAt: new Date() }).where(eq(projects.id, projectId));
}

export async function getProject(projectId: string) {
  const rows = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  return rows[0] ?? null;
}

export async function listProjects() {
  return db.select().from(projects).orderBy(desc(projects.createdAt)).limit(30);
}

// ---------------------------------------------------------------------------
// Node tree persistence
// ---------------------------------------------------------------------------

/** Persist a NodeSpec forest under a service. Top-level rows carry props.__service.
 * opts.geometryOnly strips appearance props (geometry-first pipeline stage) and
 * skips finishing-class children; opts.specIds collects row ids keyed by spec node
 * so later stages can update/extend the exact same rows. */
export async function persistForest(
  projectId: string,
  service: string,
  specs: NodeSpec[],
  opts: { geometryOnly?: boolean; specIds?: WeakMap<NodeSpec, string> } = {},
): Promise<number> {
  let count = 0;
  const FINISHING = new Set(["ParticleEmitter", "PointLight", "SpotLight", "SurfaceLight"]);
  const GEO_KEYS = new Set(["pos", "size", "rot", "shape", "mesh", "anchored", "canCollide", "attr", "__service"]);
  const PART_CLASSES = new Set(["Part", "SpawnLocation", "VehicleSeat", "MeshPart", "WedgePart"]);
  const walk = async (spec: NodeSpec, parentId: string | null, ord: number) => {
    const id = uid();
    let props: Record<string, unknown> = { ...(spec.props ?? {}) };
    if (parentId === null) props.__service = service;
    if (opts.geometryOnly && PART_CLASSES.has(spec.className)) {
      const stripped: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(props)) if (GEO_KEYS.has(k)) stripped[k] = v;
      props = stripped;
    }
    await db.insert(nodes).values({
      id,
      projectId,
      parentId,
      className: spec.className,
      name: spec.name,
      props,
      source: spec.source ?? null,
      ord,
    });
    opts.specIds?.set(spec, id);
    count++;
    let i = 0;
    for (const child of spec.children ?? []) {
      if (opts.geometryOnly && FINISHING.has(child.className)) continue;
      await walk(child, id, i++);
    }
  };
  for (let i = 0; i < specs.length; i++) await walk(specs[i], null, i);
  return count;
}

/** Stage: textures/materials — overwrite stripped geometry props with the full
 * appearance props defined by the original spec. */
export async function applyTextures(specs: NodeSpec[], specIds: WeakMap<NodeSpec, string>): Promise<number> {
  let updated = 0;
  const walk = async (spec: NodeSpec) => {
    const id = specIds.get(spec);
    if (id && spec.props) {
      await db.update(nodes).set({ props: spec.props }).where(eq(nodes.id, id));
      updated++;
    }
    for (const c of spec.children ?? []) await walk(c);
  };
  for (const s of specs) await walk(s);
  return updated;
}

/** Stage: lighting/finishing — insert the finishing-class children (lights,
 * emitters) that were withheld during the geometry stage, plus their wrappers. */
export async function applyFinishing(projectId: string, specs: NodeSpec[], specIds: WeakMap<NodeSpec, string>): Promise<number> {
  const FINISHING = new Set(["ParticleEmitter", "PointLight", "SpotLight", "SurfaceLight"]);
  let inserted = 0;
  const walk = async (spec: NodeSpec) => {
    const id = specIds.get(spec);
    if (id) {
      let ord = 500;
      for (const c of spec.children ?? []) {
        if (FINISHING.has(c.className)) {
          await persistChild(projectId, id, c, ord++);
          inserted++;
        }
      }
    }
    for (const c of spec.children ?? []) await walk(c);
  };
  for (const s of specs) await walk(s);
  return inserted;
}

async function persistChild(projectId: string, parentId: string, spec: NodeSpec, ord: number) {
  const id = uid();
  await db.insert(nodes).values({
    id, projectId, parentId, className: spec.className, name: spec.name,
    props: spec.props ?? {}, source: spec.source ?? null, ord,
  });
  let i = 0;
  for (const c of spec.children ?? []) await persistChild(projectId, id, c, 500 + i++);
}

export async function loadNodes(projectId: string): Promise<TreeNode[]> {
  const rows = await db.select().from(nodes).where(eq(nodes.projectId, projectId)).orderBy(asc(nodes.ord));
  return rows.map((r) => ({ id: r.id, parentId: r.parentId, className: r.className, name: r.name, props: (r.props as Record<string, unknown>) ?? {} }));
}

export async function loadScripts(projectId: string): Promise<ScriptRecord[]> {
  const all = await db.select().from(nodes).where(eq(nodes.projectId, projectId)).orderBy(asc(nodes.ord));
  const byId = new Map(all.map((r) => [r.id, r]));
  const out: ScriptRecord[] = [];
  const serviceOf = new Map<string, string>();
  for (const r of all) {
    const svc = (r.props as Record<string, unknown>)?.__service as string | undefined;
    if (svc) serviceOf.set(r.id, svc);
  }
  for (const r of all) {
    if (!r.source) continue;
    // compute path
    const names: string[] = [r.name];
    let cur = r.parentId;
    let service = "";
    while (cur) {
      const parent = byId.get(cur);
      if (!parent) break;
      names.unshift(parent.name);
      const svc = (parent.props as Record<string, unknown>)?.__service as string | undefined;
      if (svc) service = svc;
      cur = parent.parentId;
    }
    out.push({ path: (service ? service + "/" : "") + names.join("/"), className: r.className, source: r.source });
  }
  return out;
}

export async function clearNodes(projectId: string) {
  await db.delete(nodes).where(eq(nodes.projectId, projectId));
}

// ---------------------------------------------------------------------------
// Ops audit log
// ---------------------------------------------------------------------------

export async function logOp(projectId: string, phase: string, tool: string, args: Record<string, unknown>, status: string, result: Record<string, unknown>) {
  await db.insert(ops).values({ projectId, phase, tool, args, status, result });
}

export async function listOps(projectId: string) {
  return db.select().from(ops).where(eq(ops.projectId, projectId)).orderBy(desc(ops.id)).limit(80);
}

// ---------------------------------------------------------------------------
// Studio bridge queue
// ---------------------------------------------------------------------------

export async function queueStudioOp(projectId: string, payload: Record<string, unknown>): Promise<string> {
  const id = uid();
  await db.insert(studioOps).values({ id, projectId, payload, status: "pending" });
  return id;
}

export async function pendingStudioOps(projectId: string, limit = 40) {
  return db.select().from(studioOps).where(and(eq(studioOps.projectId, projectId), eq(studioOps.status, "pending"))).orderBy(asc(studioOps.seq)).limit(limit);
}

export async function completeStudioOp(id: string, status: "done" | "error", result: Record<string, unknown>) {
  await db.update(studioOps).set({ status, result, updatedAt: new Date() }).where(eq(studioOps.id, id));
}

export async function countPendingStudioOps(projectId: string): Promise<number> {
  const rows = await db.select().from(studioOps).where(and(eq(studioOps.projectId, projectId), eq(studioOps.status, "pending")));
  return rows.length;
}

export async function setStudioSession(projectId: string, patch: Partial<{ status: string; pluginVersion: string; placeName: string; lastHeartbeat: Date; output: unknown; hierarchy: unknown }>) {
  const existing = await db.select().from(studioSessions).where(eq(studioSessions.projectId, projectId)).limit(1);
  if (existing.length === 0) {
    await db.insert(studioSessions).values({ projectId, status: patch.status ?? "connected", pluginVersion: patch.pluginVersion, placeName: patch.placeName, lastHeartbeat: patch.lastHeartbeat ?? new Date(), output: (patch.output as never) ?? [], hierarchy: patch.hierarchy as never });
  } else {
    await db.update(studioSessions).set({ ...patch, updatedAt: new Date() }).where(eq(studioSessions.projectId, projectId));
  }
}

export async function getStudioSession(projectId: string) {
  const rows = await db.select().from(studioSessions).where(eq(studioSessions.projectId, projectId)).limit(1);
  return rows[0] ?? null;
}

// ---------------------------------------------------------------------------
// Tests / assets / messages
// ---------------------------------------------------------------------------

export async function saveTestRun(projectId: string, kind: string, status: string, summary: unknown) {
  await db.insert(testRuns).values({ id: uid(), projectId, kind, status, summary: summary as never });
}

export async function listTestRuns(projectId: string) {
  return db.select().from(testRuns).where(eq(testRuns.projectId, projectId)).orderBy(desc(testRuns.createdAt)).limit(10);
}

export async function saveAssets(projectId: string, rows: { query: string; provider: string; assetId: string | null; name: string; assetType: string; creator: string; verified: boolean; meta: unknown }[]) {
  if (rows.length === 0) return;
  await db.insert(assetsTable).values(rows.map((r) => ({ ...r, id: uid(), projectId, meta: r.meta as never })));
}

export async function listAssets(projectId: string) {
  return db.select().from(assetsTable).where(eq(assetsTable.projectId, projectId)).orderBy(desc(assetsTable.createdAt)).limit(60);
}

export async function saveMessage(projectId: string, role: string, content: string, events: StreamEvent[]) {
  await db.insert(messages).values({ id: uid(), projectId, role, content, events: events as never });
}

export async function listMessages(projectId: string) {
  return db.select().from(messages).where(eq(messages.projectId, projectId)).orderBy(asc(messages.createdAt)).limit(40);
}
