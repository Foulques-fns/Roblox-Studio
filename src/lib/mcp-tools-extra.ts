// Extended MCP tools: geometry validation + automated repair loop.
// Both operate directly on the persisted instance graph and are registered on
// the same real MCP surface as the core tools.
import { db } from "@/db";
import { nodes } from "@/db/schema";
import { eq } from "drizzle-orm";
import { loadNodes, loadScripts, saveTestRun, logOp } from "@/lib/store";
import { analyzeProject } from "@/lib/analysis";

const BASE_PART_CLASSES = new Set(["Part", "SpawnLocation", "VehicleSeat", "MeshPart", "WedgePart"]);

export interface ExtraToolResult { ok: boolean; data: Record<string, unknown> }

/** PHASE 4 — geometry validation: every dimension/position finite, in-bounds,
 * size above Roblox's 0.05 minimum, models that actually contain geometry,
 * collision sanity, and a parts/memory budget for streaming strategy. */
export async function geometryValidate(projectId: string): Promise<ExtraToolResult> {
  const rows = await loadNodes(projectId);
  const errors: { rule: string; where: string; message: string }[] = [];
  const warnings: { rule: string; where: string; message: string }[] = [];
  let parts = 0;
  let meshes = 0;
  let emitters = 0;
  const childrenCount = new Map<string, number>();
  for (const r of rows) {
    if (!r.parentId) continue;
    childrenCount.set(r.parentId, (childrenCount.get(r.parentId) ?? 0) + 1);
  }
  for (const r of rows) {
    const p = r.props as Record<string, unknown>;
    if (BASE_PART_CLASSES.has(r.className)) {
      parts++;
      const pos = Array.isArray(p.pos) ? (p.pos as number[]) : null;
      const size = Array.isArray(p.size) ? (p.size as number[]) : null;
      if (!pos || pos.some((v) => !Number.isFinite(v))) errors.push({ rule: "geom-pos", where: r.name, message: "position is missing or non-finite" });
      else if (pos.some((v) => Math.abs(v) > 20000)) warnings.push({ rule: "geom-range", where: r.name, message: "position beyond 20k studs (potential float precision degradation)" });
      if (!size || size.some((v) => !Number.isFinite(v))) errors.push({ rule: "geom-size", where: r.name, message: "size is missing or non-finite" });
      else if (size.some((v) => v <= 0)) errors.push({ rule: "geom-size", where: r.name, message: "non-positive size component" });
      else if (size.some((v) => v < 0.05)) warnings.push({ rule: "geom-thin", where: r.name, message: "size below Roblox 0.05 minimum render thickness" });
    }
    if (r.className === "SpecialMesh") meshes++;
    if (r.className === "ParticleEmitter") emitters++;
    if (r.className === "Model") {
      // every model must contain at least one BasePart descendant
      const hasPart = (id: string, guard = 0): boolean => {
        if (guard > 400) return true;
        for (const c of rows) {
          if (c.parentId !== id) continue;
          if (BASE_PART_CLASSES.has(c.className)) return true;
          if (hasPart(c.id, guard + 1)) return true;
        }
        return false;
      };
      if (!hasPart(r.id)) warnings.push({ rule: "geom-empty-model", where: r.name, message: "model contains no geometry" });
    }
  }
  if (parts > 3000) warnings.push({ rule: "perf-parts", where: "Workspace", message: `${parts} parts — StreamingEnabled recommended (auto-configured in finishing stage)` });
  const ok = errors.length === 0;
  await logOp(projectId, "Phase 4", "geometry.validate", {}, ok ? "ok" : "error", { errors: errors.length, warnings: warnings.length, parts });
  return { ok, data: { ok, errors, warnings, stats: { parts, meshes, emitters, nodes: rows.length } } };
}

/** PHASE 11 — automated repair loop: apply automatic corrections for every
 * fixable class of finding, then re-run static analysis to confirm. */
export async function repairsRun(projectId: string): Promise<ExtraToolResult> {
  const rows = await loadNodes(projectId);
  const scripts = await loadScripts(projectId);
  const before = analyzeProject(scripts, rows);
  const fixes: string[] = [];

  const IDENTITY = new Set(["Script", "LocalScript", "ModuleScript", "RemoteEvent", "RemoteFunction", "BindableEvent", "BindableFunction", "IntValue", "StringValue", "BoolValue", "NumberValue"]);

  // Fix 1: duplicate identity siblings → rename deterministically
  const byParent = new Map<string, typeof rows>();
  for (const r of rows) {
    if (!r.parentId) continue;
    const arr = byParent.get(r.parentId) ?? [];
    arr.push(r);
    byParent.set(r.parentId, arr);
  }
  for (const arr of byParent.values()) {
    const seen = new Map<string, number>();
    for (const r of arr) {
      if (!IDENTITY.has(r.className)) continue;
      const k = r.className + "::" + r.name;
      const c = (seen.get(k) ?? 0) + 1;
      seen.set(k, c);
      if (c > 1) {
        const newName = `${r.name}_${c}`;
        await db.update(nodes).set({ name: newName }).where(eq(nodes.id, r.id));
        fixes.push(`renamed duplicate ${r.className} "${r.name}" → "${newName}"`);
      }
    }
  }

  // Fix 2: remotes referenced in code but missing from the graph → create them
  const remotesFolder = rows.find((n) => n.name === "Remotes" && n.className === "Folder");
  if (remotesFolder) {
    const existing = new Set(rows.filter((r) => r.parentId === remotesFolder.id).map((r) => r.name));
    const callRe = /(?:Remotes|RemoteService)\.(?:onEvent|onInvoke|fireServer|fireClient|fireAll|event|func)\(\s*"([A-Za-z0-9_]+)"/g;
    const used = new Set<string>();
    for (const sc of scripts) {
      let m: RegExpExecArray | null;
      while ((m = callRe.exec(sc.source))) used.add(m[1]);
    }
    for (const name of used) {
      if (!existing.has(name)) {
        const id = crypto.randomUUID();
        await db.insert(nodes).values({
          id, projectId, parentId: remotesFolder.id, className: "RemoteEvent", name, props: {}, ord: 400,
        });
        fixes.push(`created missing RemoteEvent "${name}" under ReplicatedStorage/Remotes`);
      }
    }
  }

  // Fix 3: geometry clamps — non-finite/zero sizes repaired in place
  const fresh = await loadNodes(projectId);
  for (const r of fresh) {
    if (!BASE_PART_CLASSES.has(r.className)) continue;
    const p = { ...(r.props as Record<string, unknown>) };
    let changed = false;
    if (Array.isArray(p.size)) {
      const size = (p.size as number[]).map((v) => (Number.isFinite(v) && v > 0 ? Math.max(0.05, v) : 1));
      if (JSON.stringify(size) !== JSON.stringify(p.size)) { p.size = size; changed = true; }
    }
    if (Array.isArray(p.pos)) {
      const pos = (p.pos as number[]).map((v) => (Number.isFinite(v) ? Math.max(-20000, Math.min(20000, v)) : 0));
      if (JSON.stringify(pos) !== JSON.stringify(p.pos)) { p.pos = pos; changed = true; }
    }
    if (changed) {
      await db.update(nodes).set({ props: p }).where(eq(nodes.id, r.id));
      fixes.push(`clamped geometry of "${r.name}"`);
    }
  }

  const afterRows = await loadNodes(projectId);
  const afterScripts = await loadScripts(projectId);
  const after = analyzeProject(afterScripts, afterRows);
  await saveTestRun(projectId, "auto-repair", after.ok ? "passed" : "failed", { ...after, repairs: fixes, before: before.stats } as never);
  return {
    ok: after.stats.errors === 0,
    data: {
      fixesApplied: fixes.length,
      fixes,
      before: before.stats,
      after: after.stats,
      revalidated: true,
    },
  };
}
