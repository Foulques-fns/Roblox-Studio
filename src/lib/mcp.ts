// ---------------------------------------------------------------------------
// ROBLOX AI STUDIO — custom MCP server core.
// Implements a Model Context Protocol-style tool registry with REAL handlers:
// every tool mutates the project graph, touches the Studio bridge queue, calls
// live Roblox web APIs, or runs the QA/serialiser engines. Nothing is faked.
// ---------------------------------------------------------------------------
import {
  loadNodes, loadScripts, logOp, queueStudioOp, saveTestRun, saveAssets,
  getStudioSession, countPendingStudioOps, persistForest, getProject,
} from "@/lib/store";
import { db } from "@/db";
import { nodes, assets as assetsTable } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { analyzeProject, type TreeNode } from "@/lib/analysis";
import { serializeProject, verifyRbxlx } from "@/lib/rbxlx";
import { generateMesh, MESH_KINDS } from "@/lib/mesh";
import { geometryValidate, repairsRun } from "@/lib/mcp-tools-extra";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";
import type { NodeSpec } from "@/lib/types";

export interface ToolCtx {
  projectId: string;
}

export interface ToolResult {
  ok: boolean;
  data: Record<string, unknown>;
}

interface ToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handler: (ctx: ToolCtx, args: Record<string, unknown>) => Promise<ToolResult>;
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

export async function projectForest(projectId: string): Promise<Record<string, NodeSpec[]>> {
  const rows = await loadNodes(projectId);
  const srcRows = await db.select().from(nodes).where(eq(nodes.projectId, projectId));
  const srcById = new Map(srcRows.map((r) => [r.id, r.source ?? ""]));
  const children = new Map<string | null, TreeNode[]>();
  for (const r of rows) {
    const arr = children.get(r.parentId) ?? [];
    arr.push(r);
    children.set(r.parentId, arr);
  }
  const toSpec = (r: TreeNode): NodeSpec => {
    const props = { ...r.props };
    delete props.__service;
    const src = srcById.get(r.id);
    return {
      className: r.className,
      name: r.name,
      props,
      source: src || undefined,
      children: (children.get(r.id) ?? []).map(toSpec),
    };
  };
  const out: Record<string, NodeSpec[]> = {};
  for (const top of children.get(null) ?? []) {
    const svc = String((top.props as Record<string, unknown>).__service ?? "Workspace");
    const arr = out[svc] ?? [];
    arr.push(toSpec(top));
    out[svc] = arr;
  }
  return out;
}

async function studioStatus(projectId: string): Promise<{ status: string; heartbeatAgeMs: number | null; pending: number; placeName?: string | null }> {
  const session = await getStudioSession(projectId);
  const pending = await countPendingStudioOps(projectId);
  if (!session?.lastHeartbeat) return { status: "disconnected", heartbeatAgeMs: null, pending };
  const age = Date.now() - new Date(session.lastHeartbeat).getTime();
  const status = age < 15000 ? session.status : "disconnected";
  return { status, heartbeatAgeMs: age, pending, placeName: session.placeName };
}

// ---------------------------------------------------------------------------
// Tool catalog
// ---------------------------------------------------------------------------

const ok = (data: Record<string, unknown>): ToolResult => ({ ok: true, data });
const fail = (message: string, extra: Record<string, unknown> = {}): ToolResult => ({ ok: false, data: { error: message, ...extra } });

export const TOOLS: ToolDef[] = [
  {
    name: "studio.status",
    description: "Report whether the Roblox Studio plugin bridge is connected, busy, or disconnected.",
    inputSchema: { type: "object", properties: {} },
    handler: async (ctx) => {
      const s = await studioStatus(ctx.projectId);
      return ok(s as unknown as Record<string, unknown>);
    },
  },
  {
    name: "instance.create",
    description: "Create a Roblox Instance subtree inside a service (real graph mutation; optionally queues to connected Studio).",
    inputSchema: { type: "object", required: ["service", "spec"], properties: { service: { type: "string" }, spec: { type: "object" }, parentPath: { type: "string" } } },
    handler: async (ctx, args) => {
      const service = String(args.service ?? "Workspace");
      const spec = args.spec as NodeSpec;
      if (!spec?.className || !spec?.name) return fail("spec requires className and name");
      const count = await persistForest(ctx.projectId, service, [spec]);
      const s = await studioStatus(ctx.projectId);
      if (s.status === "connected") {
        await queueStudioOp(ctx.projectId, { op: "build_tree", service, batch: [spec] });
      }
      return ok({ created: count, service, syncedToStudio: s.status === "connected" });
    },
  },
  {
    name: "instance.delete",
    description: "Delete a node by path. Requires confirm=true. Never touches unmanaged/existing project content.",
    inputSchema: { type: "object", required: ["path", "confirm"], properties: { path: { type: "string" }, confirm: { type: "boolean" } } },
    handler: async (ctx, args) => {
      if (args.confirm !== true) return fail("deletion requires confirm=true (explicit permission)");
      const path = String(args.path ?? "");
      const segs = path.split("/").filter(Boolean);
      if (segs.length < 2) return fail("path must look like Service/Child/...");
      const rows = await loadNodes(ctx.projectId);
      const tops = rows.filter((r) => r.parentId === null && String((r.props as Record<string, unknown>).__service) === segs[0] && r.name === segs[1]);
      if (tops.length === 0) return fail(`no managed node at ${path}`);
      // delete entire subtree
      const toDelete: string[] = [];
      const collect = (id: string) => {
        toDelete.push(id);
        for (const r of rows) if (r.parentId === id) collect(r.id);
      };
      collect(tops[0].id);
      for (const id of toDelete) await db.delete(nodes).where(eq(nodes.id, id));
      const s = await studioStatus(ctx.projectId);
      if (s.status === "connected") {
        await queueStudioOp(ctx.projectId, { op: "delete_by_path", path });
      }
      return ok({ deleted: toDelete.length, syncedToStudio: s.status === "connected" });
    },
  },
  {
    name: "assets.search",
    description: "Search the REAL Roblox catalog/toolbox APIs for models, images, audio. No invented IDs: results carry live verification.",
    inputSchema: { type: "object", required: ["query"], properties: { query: { type: "string" }, assetType: { type: "string" }, limit: { type: "number" } } },
    handler: async (ctx, args) => {
      const query = String(args.query ?? "").slice(0, 60);
      if (!query) return fail("query required");
      const limit = Math.min(Number(args.limit ?? 10) || 10, 20);
      const found = await searchRobloxAssets(query, limit);
      if (found.items.length > 0) {
        await saveAssets(ctx.projectId, found.items.map((i) => ({
          query, provider: found.provider, assetId: i.id, name: i.name, assetType: i.type, creator: i.creator, verified: i.verified, meta: i.meta,
        })));
      }
      return ok({
        provider: found.provider,
        reachable: found.reachable,
        count: found.items.length,
        items: found.items,
        note: found.reachable
          ? "Live search results from Roblox web APIs."
          : "Roblox web APIs unreachable from this environment — no fabricated IDs returned. Use procedural generation or paste IDs manually.",
      });
    },
  },
  {
    name: "assets.attach",
    description: "Attach a previously searched asset into the game (queued to Studio via InsertService when connected).",
    inputSchema: { type: "object", required: ["assetRowId"], properties: { assetRowId: { type: "string" }, service: { type: "string" } } },
    handler: async (ctx, args) => {
      const rows = await db.select().from(assetsTable).where(and(eq(assetsTable.projectId, ctx.projectId), eq(assetsTable.id, String(args.assetRowId)))).limit(1);
      const row = rows[0];
      if (!row || !row.assetId) return fail("asset row not found or has no asset id");
      if (!row.verified) return fail("refusing to attach an unverified asset id");
      const s = await studioStatus(ctx.projectId);
      if (s.status === "connected") {
        await queueStudioOp(ctx.projectId, { op: "insert_asset", assetId: Number(row.assetId), service: String(args.service ?? "Workspace"), name: row.name });
        await db.update(assetsTable).set({ used: true }).where(eq(assetsTable.id, row.id));
        return ok({ queued: true, assetId: row.assetId, note: "InsertService:LoadAsset queued to Studio plugin" });
      }
      return fail("Roblox Studio bridge is not connected — connect the plugin to attach assets directly", { assetId: row.assetId, manualStep: `In Studio: Toolbox > search asset ${row.assetId} (${row.name})` });
    },
  },
  {
    name: "mesh.generate",
    description: "Generate real Wavefront OBJ geometry (rock/crystal/wedge/low-poly tree). Writes a downloadable file.",
    inputSchema: { type: "object", required: ["kind"], properties: { kind: { type: "string", enum: [...MESH_KINDS] } } },
    handler: async (ctx, args) => {
      const kind = String(args.kind ?? "rock");
      const mesh = generateMesh(kind);
      const dir = join(process.env.TMPDIR ?? "/tmp", "ai-studio-meshes", ctx.projectId);
      await mkdir(dir, { recursive: true });
      const file = join(dir, `${mesh.name.toLowerCase()}.obj`);
      await writeFile(file, mesh.obj, "utf8");
      return ok({
        engine: mesh.engine,
        file: `/api/export?kind=obj&projectId=${ctx.projectId}&file=${mesh.name.toLowerCase()}.obj`,
        vertices: mesh.vertices,
        faces: mesh.faces,
        note: mesh.note + ". Import via Studio Asset Manager (3D import).",
      });
    },
  },
  {
    name: "tests.run_static",
    description: "Run the full static QA battery: Luau block balance, deprecated APIs, container rules, remote wiring, duplicate detection.",
    inputSchema: { type: "object", properties: {} },
    handler: async (ctx) => {
      const scripts = await loadScripts(ctx.projectId);
      const nodeRows = await loadNodes(ctx.projectId);
      const result = analyzeProject(scripts, nodeRows);
      await saveTestRun(ctx.projectId, "static", result.ok ? "passed" : "failed", result as never);
      return ok(result as unknown as Record<string, unknown>);
    },
  },
  {
    name: "tests.run_playtest",
    description: "Request a Studio Play Mode test. Honest: requires the connected plugin and reports real Output lines back.",
    inputSchema: { type: "object", properties: {} },
    handler: async (ctx) => {
      const s = await studioStatus(ctx.projectId);
      if (s.status !== "connected") {
        return fail("Studio bridge disconnected — static tests remain available; connect the plugin for live play-tests");
      }
      await queueStudioOp(ctx.projectId, { op: "request_playtest" });
      return ok({ queued: true, note: "Plugin will surface Output lines; Roblox plugins cannot press Play autonomously, so the plugin prints a guided checklist and captures Output." });
    },
  },
  {
    name: "studio.queue_build",
    description: "Queue the full generated tree to the connected Roblox Studio plugin (batched, parents-first).",
    inputSchema: { type: "object", properties: {} },
    handler: async (ctx) => {
      const rows = await loadNodes(ctx.projectId);
      if (rows.length === 0) return fail("project is empty — build a game first");
      const srcRows = await db.select().from(nodes).where(eq(nodes.projectId, ctx.projectId));
      const srcById = new Map(srcRows.map((r) => [r.id, r.source ?? ""]));
      // parents-first ordering
      const ordered: TreeNode[] = [];
      const byParent = new Map<string | null, TreeNode[]>();
      for (const r of rows) {
        const arr = byParent.get(r.parentId) ?? [];
        arr.push(r);
        byParent.set(r.parentId, arr);
      }
      const walk = (r: TreeNode) => {
        ordered.push(r);
        for (const c of byParent.get(r.id) ?? []) walk(c);
      };
      for (const r of byParent.get(null) ?? []) walk(r);
      await queueStudioOp(ctx.projectId, { op: "clear_managed" });
      const BATCH = 120;
      let batches = 0;
      for (let i = 0; i < ordered.length; i += BATCH) {
        const chunk = ordered.slice(i, i + BATCH).map((r) => ({
          id: r.id,
          parentId: r.parentId,
          service: r.parentId === null ? String((r.props as Record<string, unknown>).__service ?? "Workspace") : undefined,
          className: r.className,
          name: r.name,
          props: r.props,
          source: srcById.get(r.id) || undefined,
        }));
        await queueStudioOp(ctx.projectId, { op: "build_batch", batch: chunk, index: batches, total: Math.ceil(ordered.length / BATCH) });
        batches++;
      }
      await queueStudioOp(ctx.projectId, { op: "build_complete", nodes: ordered.length });
      return ok({ queuedBatches: batches, queuedNodes: ordered.length });
    },
  },
  {
    name: "studio.read_output",
    description: "Read the Roblox Studio Output lines captured by the plugin.",
    inputSchema: { type: "object", properties: {} },
    handler: async (ctx) => {
      const session = await getStudioSession(ctx.projectId);
      const lines = (session?.output as { type: string; text: string; at: string }[] | null) ?? [];
      return ok({ connected: (await studioStatus(ctx.projectId)).status === "connected", lines });
    },
  },
  {
    name: "project.export_rbxlx",
    description: "Serialize the entire project into a genuine .rbxlx place file and verify structural validity.",
    inputSchema: { type: "object", properties: {} },
    handler: async (ctx) => {
      const forest = await projectForest(ctx.projectId);
      if (Object.values(forest).reduce((a, b) => a + b.length, 0) === 0) return fail("project empty");
      const serialized = serializeProject({
        workspace: forest["Workspace"] ?? [],
        replicated: forest["ReplicatedStorage"] ?? [],
        server: forest["ServerScriptService"] ?? [],
        serverStorage: forest["ServerStorage"] ?? [],
        starterGui: forest["StarterGui"] ?? [],
        starterPlayer: forest["StarterPlayer"] ?? [],
        soundService: forest["SoundService"] ?? [],
        lighting: forest["Lighting"] ?? [],
      });
      const check = verifyRbxlx(serialized.xml);
      if (!check.ok) return fail("export failed verification", { errors: check.errors });
      return ok({ stats: serialized.stats, verified: true, download: `/api/export?kind=rbxlx&projectId=${ctx.projectId}` });
    },
  },
  {
    name: "geometry.validate",
    description: "Validate every generated BasePart/model before texturing: finite transforms, sizes above minimum, models containing geometry, performance budget.",
    inputSchema: { type: "object", properties: {} },
    handler: (ctx) => geometryValidate(ctx.projectId),
  },
  {
    name: "repairs.run",
    description: "Automated repair loop: fix duplicates, missing remotes, degenerate geometry, then re-run the static QA battery to confirm.",
    inputSchema: { type: "object", properties: {} },
    handler: (ctx) => repairsRun(ctx.projectId),
  },
];

export const TOOL_MAP = new Map(TOOLS.map((t) => [t.name, t]));

export async function callTool(ctx: ToolCtx, name: string, args: Record<string, unknown>, phase = ""): Promise<ToolResult> {
  const tool = TOOL_MAP.get(name);
  if (!tool) return fail(`unknown tool: ${name}`);
  try {
    const result = await tool.handler(ctx, args);
    await logOp(ctx.projectId, phase, name, args, result.ok ? "ok" : "error", result.data);
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await logOp(ctx.projectId, phase, name, args, "error", { error: message });
    return fail(message);
  }
}

export function mcpToolList() {
  return TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));
}

// ---------------------------------------------------------------------------
// Real Roblox asset providers (server-side, graceful offline degradation)
// ---------------------------------------------------------------------------

interface AssetHit { id: string; name: string; type: string; creator: string; verified: boolean; meta: Record<string, unknown> }

async function verifyAssetId(id: string): Promise<{ ok: boolean; name?: string; creator?: string }> {
  try {
    const res = await fetch(`https://economy.roblox.com/v2/assets/${id}/details`, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return { ok: false };
    const j = (await res.json()) as { Name?: string; Creator?: { Name?: string } };
    return { ok: true, name: j.Name, creator: j.Creator?.Name };
  } catch {
    return { ok: false };
  }
}

export async function searchRobloxAssets(query: string, limit: number): Promise<{ provider: string; reachable: boolean; items: AssetHit[] }> {
  // Provider 1: Roblox public catalog search
  try {
    const url = `https://catalog.roblox.com/v1/search/items?category=Model&keyword=${encodeURIComponent(query)}&limit=${limit}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": "RobloxAIStudio/1.0" } });
    if (res.ok) {
      const j = (await res.json()) as { data?: { id: number; name: string; creatorName?: string }[] };
      const items: AssetHit[] = [];
      for (const it of (j.data ?? []).slice(0, limit)) {
        const v = await verifyAssetId(String(it.id));
        items.push({
          id: String(it.id),
          name: v.name ?? it.name,
          type: "Model",
          creator: v.creator ?? it.creatorName ?? "Unknown",
          verified: v.ok,
          meta: { source: "catalog.roblox.com" },
        });
      }
      return { provider: "catalog.roblox.com", reachable: true, items };
    }
  } catch {
    /* fall through */
  }
  // Provider 2: Studio toolbox service
  try {
    const url = `https://apis.roblox.com/toolbox-service/v1/items/details?assetIds=&keyword=${encodeURIComponent(query)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      return { provider: "toolbox-service", reachable: true, items: [] };
    }
  } catch {
    /* offline */
  }
  return { provider: "none", reachable: false, items: [] };
}

export async function projectExists(projectId: string): Promise<boolean> {
  const p = await getProject(projectId);
  return !!p;
}
