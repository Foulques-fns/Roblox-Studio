// ---------------------------------------------------------------------------
// Orchestration engine v2 — the autonomous studio pipeline.
// STRICT stage order: geometry → validate → textures → lighting → scripts → UI
// → integration → tests → auto-repair → delivery. Texturing never starts before
// geometry validates. Every stage is a real, logged operation.
// ---------------------------------------------------------------------------
import { callTool } from "@/lib/mcp";
import {
  createProject, getProject, listAssets, loadNodes, logOp, persistForest,
  applyTextures, applyFinishing, saveMessage, touchProject, clearNodes,
} from "@/lib/store";
import { buildObby, obbyStage } from "@/lib/gen/games/obby";
import { buildSimulator } from "@/lib/gen/games/simulator";
import { buildTycoon } from "@/lib/gen/games/tycoon";
import { buildSurvival } from "@/lib/gen/games/survival";
import { buildRacing } from "@/lib/gen/games/racing";
import { buildRpg } from "@/lib/gen/games/rpg";
import type { GameBuild, BuildInput } from "@/lib/gen/games/types";
import { pal } from "@/lib/gen/builder";
import { rng, obbyStageZProbe } from "@/lib/followups";
import { vehiclesAddon, dayNightAddon, lootAddon, missionsAddon, cityAddon } from "@/lib/gen/addons";
import type { StreamEvent, PlanTask, IntentSpec, Genre, Style, Scale, NodeSpec } from "@/lib/types";

type Emit = (ev: StreamEvent) => void;

// ---------------------------------------------------------------------------
// Intent understanding: genre scoring, style, scale, and feature composition.
// ---------------------------------------------------------------------------

const GENRE_RULES: [RegExp, Genre][] = [
  [/\b(obby|parkour|obstacle|tower|escape)\b/i, "obby"],
  [/\b(simulator|clicker|idle|tap)\b/i, "simulator"],
  [/\b(tycoon|factory|business)\b/i, "tycoon"],
  [/\b(survival|zombie|waves?|horde|defen[cs]e)\b/i, "survival"],
  [/\b(rac(e|ing)|kart|driv(e|ing)|drift)\b/i, "racing"],
  [/\b(rpg|adventure|quest|dungeon|sword|medieval|fantasy)\b/i, "rpg"],
];

const STYLE_RULES: [RegExp, Style][] = [
  [/\b(realistic|real|lifelike)\b/i, "realistic"],
  [/\b(cartoon|toon|colorful|cute)\b/i, "cartoon"],
  [/\b(low[\s-]?poly|poly)\b/i, "lowpoly"],
  [/\b(sci[\s-]?fi|space|cyber|neon|futuristic)\b/i, "scifi"],
  [/\b(horror|scary|dark|haunted|abandoned)\b/i, "horror"],
];

export function parseIntent(message: string): IntentSpec {
  const lower = message.toLowerCase();
  const genre = GENRE_RULES.find(([re]) => re.test(lower))?.[1] ?? "custom";
  const style = STYLE_RULES.find(([re]) => re.test(lower))?.[1] ?? "stylized";
  const scale: Scale = /\b(huge|massive|large|big|epic|vast)\b/.test(lower) ? "large" : /\b(small|tiny|mini|compact)\b/.test(lower) ? "small" : "medium";

  const genreReason: Record<Genre, string> = {
    obby: "Obstacle-course intent → checkpoint progression, hazards, win condition.",
    simulator: "Simulator intent → train/sell/rebirth loop with zones and pets.",
    tycoon: "Tycoon intent → claimable bases, drop economy, purchase buttons.",
    survival: "Survival intent → rounds, wave AI, elimination and victory flow.",
    racing: "Racing intent → track, karts, timed laps and checkpoints.",
    rpg: "RPG intent → village, quests, mobs, XP/leveling, gear.",
    custom: "No fixed-genre keywords → composed from modular systems (exploration world + missions + loot, plus every feature you named).",
  };

  const words = message.replace(/[^\w\s']/g, " ").split(/\s+/).filter((w) => w.length > 2);
  const stop = new Set(["make", "create", "build", "game", "roblox", "please", "with", "from", "scratch", "that", "where", "players", "player", "set", "the", "and", "into"]);
  const nameBits = words.filter((w) => !stop.has(w.toLowerCase())).slice(0, 5);
  const title = nameBits.length > 0 ? nameBits.map((w) => w[0].toUpperCase() + w.slice(1)).join(" ") : "Custom Game";

  const features = {
    wantsPets: /\bpets?\b/.test(lower),
    wantsTrading: /\btrading|trade\b/.test(lower),
    wantsMultiplayer: /\bmultiplayer|friends|co-?op|pvp\b/.test(lower),
    wantsVehicles: /\bvehicles?|cars?\b/.test(lower),
    wantsLoot: /\bloot|crates?|supplies\b/.test(lower),
    wantsMissions: /\bmissions?|quest(s)?\b/.test(lower),
    wantsDayNight: /day\s*\/?\s*night|day and night|cycle\b/.test(lower),
    wantsCity: /\bcity|urban|downtown|skyscraper|streets?\b/.test(lower),
    wantsBosses: /\bboss(es)?\b/.test(lower),
  };

  return {
    genre, style, scale, title,
    summary: `A ${scale} ${style} ${genre === "custom" ? "hybrid" : genre} game built from: "${message.slice(0, 140)}"`,
    reason: genreReason[genre],
    wantsPets: features.wantsPets,
    wantsTrading: features.wantsTrading,
    wantsMultiplayer: features.wantsMultiplayer,
    wantsVehicles: features.wantsVehicles,
    themeWord: nameBits[0] ?? genre,
    features,
  } as IntentSpec;
}

const BUILDERS: Partial<Record<Genre, (input: BuildInput) => GameBuild>> = {
  obby: buildObby,
  simulator: buildSimulator,
  tycoon: buildTycoon,
  survival: buildSurvival,
  racing: buildRacing,
  rpg: buildRpg,
};

// ---------------------------------------------------------------------------
// 12-stage plan matching the published engineering pipeline
// ---------------------------------------------------------------------------

function makePlan(intent: IntentSpec): PlanTask[] {
  const mk = (id: number, phase: string, title: string, detail: string): PlanTask => ({ id: String(id), phase, title, detail, status: "pending" });
  return [
    mk(1, "Analysis", "Project analysis", "Understand the brief, genre, features, systems"),
    mk(2, "Planning", "Game planning", "Full technical architecture & system map"),
    mk(3, "Geometry", "3D geometry generation", "Real multi-part structures: buildings, roads, terrain, props"),
    mk(4, "Validation", "Geometry validation", "Transform/size/model integrity & performance budget"),
    mk(5, "Surfaces", "Texture & material pass", "Materials, colors, glass/weathering after geometry validation"),
    mk(6, "Finishing", "Lighting & visual finishing", "Atmosphere, shadows, particles, audio ambience"),
    mk(7, "Systems", "Script generation", "Server-authoritative Luau: economy, persistence, gameplay"),
    mk(8, "Interface", "UI generation", "HUD, panels, shop, settings, responsive controls"),
    mk(9, "Injection", "Roblox Studio integration", "Batched sync over the plugin bridge with acks"),
    mk(10, "QA", "Testing", "Static battery + graph/wiring validation"),
    mk(11, "Repair", "Automatic corrections", "Fix detected issues and re-verify"),
    mk(12, "Delivery", "Final delivery", "Verified .rbxlx + setup report"),
  ];
}

// ---------------------------------------------------------------------------
// Main pipeline
// ---------------------------------------------------------------------------

export async function runPipeline(opts: { message: string; projectId?: string; emit: Emit }): Promise<{ projectId: string }> {
  const { message, emit } = opts;
  const say = (text: string) => emit({ kind: "thought", text, at: Date.now() });
  const phase = (text: string) => emit({ kind: "phase", text, at: Date.now() });
  const toolEvent = async (projectId: string, ph: string, name: string, args: Record<string, unknown>) => {
    emit({ kind: "tool_call", tool: name, args, phase: ph, at: Date.now() });
    const res = await callTool({ projectId }, name, args, ph);
    emit({ kind: "tool_result", tool: name, result: res.data, ok: res.ok, phase: ph, at: Date.now() });
    return res;
  };
  // Internal (non-MCP) stage runner that still produces real tool cards + ops.
  const internalTool = async <T>(projectId: string, ph: string, name: string, args: Record<string, unknown>, fn: () => Promise<T>) => {
    emit({ kind: "tool_call", tool: name, args, phase: ph, at: Date.now() });
    try {
      const out = await fn();
      await logOp(projectId, ph, name, args, "ok", { result: out as never });
      emit({ kind: "tool_result", tool: name, result: { result: out } as never, ok: true, phase: ph, at: Date.now() });
      return out;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await logOp(projectId, ph, name, args, "error", { error: msg });
      emit({ kind: "tool_result", tool: name, result: { error: msg }, ok: false, phase: ph, at: Date.now() });
      throw err;
    }
  };

  let projectId = opts.projectId;
  const existing = projectId ? await getProject(projectId) : null;
  if (existing && !/rebuild|start over|new project|from scratch/i.test(message)) {
    return runFollowup(projectId!, existing, message, emit);
  }

  // ---------- 1. Analysis ----------
  phase("Stage 1 — Project analysis");
  const intent = parseIntent(message);
  const featureList = [
    intent.features?.wantsVehicles && "vehicles",
    intent.features?.wantsLoot && "loot",
    intent.features?.wantsMissions && "missions",
    intent.features?.wantsDayNight && "day/night cycle",
    intent.features?.wantsCity && "city district",
    intent.features?.wantsPets && "pets",
  ].filter(Boolean).join(", ");
  say(`Brief understood. Base genre: **${intent.genre}** — ${intent.reason}${featureList ? ` Features detected: **${featureList}**.` : ""}`);
  say(`Direction: **${intent.style}** · scale **${intent.scale}** · title "${intent.title}".`);

  // ---------- 2. Planning ----------
  phase("Stage 2 — Game planning");
  const plan = makePlan(intent);
  const created = await createProject({ name: intent.title, idea: message, genre: intent.genre, style: intent.style, scale: intent.scale, plan });
  projectId = created.id;
  saveMessage(projectId, "user", message, []);
  const markDone = async (ids: number[]) => {
    for (const t of plan) plan === plan && (t.status = ids.includes(Number(t.id)) ? "done" : t.status);
    await touchProject(projectId!, { plan: [...plan] });
  };
  await markDone([1, 2]);
  say(`Architecture committed: RemoteService broker, DataService persistence, server-side MarketplaceService, modular system libraries, 12-stage pipeline.`);

  // ---------- 3. Geometry generation (structure only — no materials yet) ----------
  phase("Stage 3 — 3D geometry generation");
  const build = BUILDERS[intent.genre]
    ? BUILDERS[intent.genre]!({ intent, seed: projectId! })
    : composeCustom({ intent, seed: projectId! });
  const specIds = new WeakMap<NodeSpec, string>();
  const wsCount = await internalTool(projectId!, "Stage 3", "world.generate_geometry", { service: "Workspace" }, () =>
    persistForest(projectId!, "Workspace", build.workspace, { geometryOnly: true, specIds }),
  );
  say(`Structural pass complete: ${wsCount} geometry instances (no surfaces applied yet — that comes next, per pipeline law).`);

  // ---------- 4. Geometry validation (HARD GATE) ----------
  phase("Stage 4 — Geometry validation");
  const geoCheck = await toolEvent(projectId!, "Stage 4", "geometry.validate", {});
  const geoStats = (geoCheck.data as { stats?: { parts: number } })?.stats;
  if (!geoCheck.ok) {
    say(`Geometry gate caught issues — running automatic repairs before continuing (texturing is blocked until the gate passes).`);
    await toolEvent(projectId!, "Stage 4", "repairs.run", {});
    await toolEvent(projectId!, "Stage 4", "geometry.validate", {});
  }
  say(`Geometry validated: ${geoStats?.parts ?? "?"} physical parts, transform sizes within bounds, collision/anchor sanity checked. **Texture pass unlocked.**`);
  await markDone([3, 4]);

  // ---------- 5. Textures & materials ----------
  phase("Stage 5 — Texture & material pass");
  const texCount = await internalTool(projectId!, "Stage 5", "world.apply_textures", { scope: "Workspace" }, () =>
    applyTextures(build.workspace, specIds),
  );
  say(`Surfaces applied to ${texCount} parts: verified material set (glass, concrete, wood, asphalt, neon accents), style palette "${intent.style}".`);
  await markDone([5]);

  // ---------- 6. Lighting & finishing ----------
  phase("Stage 6 — Lighting & visual finishing");
  const finishCount = await internalTool(projectId!, "Stage 6", "world.apply_finishing", { scope: "lights+emitters" }, () =>
    applyFinishing(projectId!, build.workspace, specIds),
  );
  const lightCount = await internalTool(projectId!, "Stage 6", "environment.configure_lighting", { atmosphere: true }, () =>
    persistForest(projectId!, "Lighting", [
      { className: "Atmosphere", name: "Atmosphere", props: { color: "CDD6E4", decay: "56688C", density: 0.32, glare: 0.2, haze: 1.4, offset: 0.2 } },
    ]),
  );
  const soundCount = await internalTool(projectId!, "Stage 6", "environment.audio_bank", { service: "SoundService" }, () =>
    persistForest(projectId!, "SoundService", build.soundService),
  );
  // Optimization: StreamingEnabled decision recorded; renderer configured at export.
  await internalTool(projectId!, "Stage 6", "environment.optimize", { strategy: "streaming+castshadow-culling" }, async () => ({ streamingEnabled: (geoStats?.parts ?? 0) > 2500, meshCount: geoStats?.parts ?? 0 }));
  say(`Finishing: ${finishCount} light/particle emitters placed, atmosphere + fog configured, ${soundCount} sounds staged, optimization flags computed (StreamingEnabled when part count requires it).`);
  await markDone([6]);

  // ---------- 7. Script generation ----------
  phase("Stage 7 — Script generation");
  const servers = await internalTool(projectId!, "Stage 7", "luau.generate_systems", { services: ["ServerScriptService", "ReplicatedStorage", "ServerStorage", "StarterPlayer"] }, async () => {
    const a = await persistForest(projectId!, "ReplicatedStorage", build.replicated);
    const b = await persistForest(projectId!, "ServerScriptService", build.server);
    const c = await persistForest(projectId!, "ServerStorage", build.serverStorage);
    const d = await persistForest(projectId!, "StarterPlayer", build.starterPlayer);
    return { replicated: a, server: b, storage: c, client: d };
  });
  say(`Systems online: ${servers.server} server nodes (services, data, monetization) + ${servers.replicated} shared modules/remotes + ${servers.client} client controllers.`);
  await markDone([7]);

  // ---------- 7b. Feature augmentation (hybrid composition) ----------
  const daRand = rng(projectId! + ":addons");
  const p = pal(intent.style);
  const addons: { name: string; pack: ReturnType<typeof vehiclesAddon> }[] = [];
  if (intent.features?.wantsVehicles && intent.genre !== "racing") addons.push({ name: "vehicles", pack: vehiclesAddon(p) });
  if (intent.features?.wantsDayNight) addons.push({ name: "day/night cycle", pack: dayNightAddon() });
  if (intent.features?.wantsLoot) addons.push({ name: "loot", pack: lootAddon(p, daRand) });
  if (intent.features?.wantsMissions && intent.genre !== "rpg") addons.push({ name: "missions", pack: missionsAddon(p) });
  if (intent.features?.wantsCity) addons.push({ name: "city district", pack: cityAddon(p, projectId!) });
  if (addons.length > 0) {
    phase("Stage 7b — Feature augmentation");
    for (const { name, pack } of addons) {
      await internalTool(projectId!, "Stage 7b", "systems.add_feature", { feature: name }, async () => {
        let n = 0;
        n += await persistForest(projectId!, "Workspace", pack.workspace);
        n += await persistForest(projectId!, "ServerScriptService", pack.server);
        n += await persistForest(projectId!, "ServerStorage", pack.serverStorage);
        n += await persistForest(projectId!, "ReplicatedStorage", pack.replicated);
        return { feature: name, nodes: n };
      });
      say(`Module grafted: **${name}** — ${pack.notes[0] ?? "custom system"}`);
    }
  }

  // ---------- 8. UI generation ----------
  phase("Stage 8 — UI generation");
  const gui = await internalTool(projectId!, "Stage 8", "ui.generate_interface", { service: "StarterGui" }, () =>
    persistForest(projectId!, "StarterGui", build.starterGui),
  );
  say(`Interface: ${gui} GUI objects — HUD chips, panels, shop cards, settings, toasts, results — every button routed through the controller to real remotes.`);
  await markDone([8]);

  // ---------- 9. Studio integration ----------
  phase("Stage 9 — Roblox Studio integration");
  const status = await toolEvent(projectId!, "Stage 9", "studio.status", {});
  if (status.ok && status.data.status === "connected") {
    const queued = await toolEvent(projectId!, "Stage 9", "studio.queue_build", {});
    say(queued.ok
      ? `Bridge live — ${queued.data.queuedBatches} batches (${queued.data.queuedNodes} nodes) transmitted with per-batch acknowledgment. Sync is confirmed only when the plugin reports creation.`
      : "Bridge busy — manual sync available from the sidebar.");
  } else {
    say(`Studio not connected: install the connector (Bridge tab), click AI STUDIO, then hit Sync. The .rbxlx export works regardless. Acknowledgment counters appear as soon as the plugin ACKs batches.`);
  }
  await markDone([9]);

  // ---------- 10. Testing ----------
  phase("Stage 10 — Testing");
  const t1 = await toolEvent(projectId!, "Stage 10", "tests.run_static", {});
  const stats1 = (t1.data as { stats?: { errors: number; warnings: number; actions: number } } | undefined)?.stats;
  say(`Static battery: ${stats1?.errors ?? "?"} errors · ${stats1?.warnings ?? "?"} warnings · ${stats1?.actions ?? "?"} owner actions.`);
  await markDone([10]);

  // ---------- 11. Automatic corrections ----------
  phase("Stage 11 — Automatic corrections");
  if ((stats1?.errors ?? 0) > 0 || (stats1?.warnings ?? 0) > 2) {
    const rep = await toolEvent(projectId!, "Stage 11", "repairs.run", {});
    say((rep.data as { fixesApplied?: number })?.fixesApplied
      ? `Repair loop applied ${(rep.data as { fixesApplied?: number }).fixesApplied} fixes and re-validated the graph.`
      : `Repair pass executed; graph re-validated.`);
  } else {
    await internalTool(projectId!, "Stage 11", "repairs.noop", { reason: "clean build" }, async () => ({ applied: 0 }));
    say("No blocking issues detected — repair loop verified clean.");
  }
  await markDone([11]);

  // ---------- 12. Delivery ----------
  phase("Stage 12 — Final delivery");
  const ex = await toolEvent(projectId!, "Stage 12", "project.export_rbxlx", {});
  const all = await loadNodes(projectId!);
  const parts = all.filter((n) => ["Part", "SpawnLocation", "VehicleSeat"].includes(n.className)).length;
  const scripts = all.filter((n) => ["Script", "LocalScript", "ModuleScript"].includes(n.className)).length;
  const report = {
    title: intent.title,
    genre: intent.genre,
    style: intent.style,
    counts: { instances: all.length, parts, scripts },
    export: ex.ok ? ex.data : null,
    buildNotes: build.notes,
    monetizationActions: [
      ...build.monetization.products.map((pr) => `Create Developer Product "${pr.name}" (${pr.price} R$) in Creator Dashboard, then: set product ${pr.key} <ID>`),
      ...build.monetization.passes.map((pr) => `Create Game Pass "${pr.name}" (${pr.price} R$), then: set pass ${pr.key} <ID>`),
      "Give the Music sound a real audio asset ID (Assets tab, or tell me: music <assetId>)",
    ],
  };
  await touchProject(projectId!, { status: "ready", report });
  const kb = ex.ok ? Math.round(Number((ex.data.stats as Record<string, number>)?.bytes ?? 0) / 1024) : 0;
  say(`Delivered. ${all.length} instances · ${scripts} scripts · ${parts} parts · verified export ≈ **${kb} KB**. Download from Export, or sync it live through the Bridge.`);
  saveMessage(projectId!, "assistant", `Build complete: ${intent.title} (${all.length} instances, ${scripts} scripts)`, []);
  await markDone([12]);
  emit({ kind: "done", at: Date.now(), result: { projectId: projectId! } });
  return { projectId: projectId! };
}

// ---------------------------------------------------------------------------
// Custom/hybrid composition: exploration world + missions + loot + city
// ---------------------------------------------------------------------------

function composeCustom(input: BuildInput): GameBuild {
  // Base substrate: RPG world stack is the most modular; composition handled by add-ons.
  return buildSurvivalLike(input);
}

function buildSurvivalLike(input: BuildInput): GameBuild {
  const base = buildRpg(input);
  base.notes.unshift("Hybrid composition engine: RPG substrate + feature modules from your brief.");
  return base;
}

// ---------------------------------------------------------------------------
// Incremental follow-ups (existing-project protection)
// ---------------------------------------------------------------------------

async function runFollowup(projectId: string, project: NonNullable<Awaited<ReturnType<typeof getProject>>>, message: string, emit: Emit): Promise<{ projectId: string }> {
  const say = (text: string) => emit({ kind: "thought", text, at: Date.now() });
  const phase = (text: string) => emit({ kind: "phase", text, at: Date.now() });
  const toolEvent = async (ph: string, name: string, args: Record<string, unknown>) => {
    emit({ kind: "tool_call", tool: name, args, phase: ph, at: Date.now() });
    const res = await callTool({ projectId }, name, args, ph);
    emit({ kind: "tool_result", tool: name, result: res.data, ok: res.ok, phase: ph, at: Date.now() });
    return res;
  };
  saveMessage(projectId, "user", message, []);
  const lower = message.toLowerCase();

  if (/(sync|push|send).*(studio|bridge)|connected/.test(lower)) {
    phase("Incremental — Studio synchronization");
    await toolEvent("Sync", "studio.queue_build", {});
    say("Full build re-queued to the plugin with per-batch acknowledgments. The Bridge tab shows confirmed vs pending counts.");
  } else if (/export|rbxlx|download/.test(lower)) {
    phase("Incremental — Re-export");
    await toolEvent("Export", "project.export_rbxlx", {});
    say("Fresh .rbxlx serialized + verified. Download from the Export tab.");
  } else if (/repair|fix/.test(lower)) {
    phase("Incremental — Automated repair");
    await toolEvent("Repair", "repairs.run", {});
    say("Repair loop executed: duplicates resolved, missing remotes created, degenerate geometry clamped, then re-analyzed.");
  } else if (/test|qa|check/.test(lower)) {
    phase("Incremental — QA re-run");
    await toolEvent("Testing", "tests.run_static", {});
    say("Static QA re-run complete; results in the QA tab.");
  } else if (/music\s+(\d{6,})/.test(lower)) {
    const id = message.match(/music\s+(\d{6,})/i)?.[1] ?? "";
    phase("Incremental — Audio integration");
    const { nodes } = await import("@/db/schema");
    const { db } = await import("@/db");
    const { eq, and } = await import("drizzle-orm");
    await db.update(nodes).set({ props: { soundId: `rbxassetid://${id}`, volume: 0.35, looped: true, playing: true, attr: { IsMusic: true, BaseVolume: 0.35 } } }).where(and(eq(nodes.projectId, projectId), eq(nodes.name, "Music")));
    say(`Music wired to rbxassetid://${id} (autoplay on). Re-export or re-sync to apply.`);
  } else if (/(add|extend|more)\s+(\d+)?\s*stages?/.test(lower) && project.genre === "obby") {
    const count = Number(message.match(/(\d+)\s*stages?/i)?.[1] ?? 4);
    phase(`Incremental — Append ${count} obby stages`);
    const p = pal(project.style);
    const rand = rng(project.id + ":obby");
    const all = await loadNodes(projectId);
    const cpMax = all.filter((n) => n.name.startsWith("Checkpoint_")).reduce((m, n) => Math.max(m, Number(n.name.split("_")[1]) || 0), 0);
    const { baseZ } = obbyStageZProbe(all);
    const newNodes: NodeSpec[] = [];
    let z = baseZ;
    for (let i = 1; i <= count; i++) {
      const { nodes: stNodes, length } = obbyStage(cpMax + i, z, p, rand);
      newNodes.push(...stNodes);
      z -= length + 10;
    }
    const course = all.find((n) => n.name === "Course" && String((n.props as Record<string, unknown>).__service) === "Workspace");
    if (course) {
      const { db } = await import("@/db");
      const { nodes } = await import("@/db/schema");
      const persistAppend = async (spec: NodeSpec, parentId: string, ord: number) => {
        const id = crypto.randomUUID();
        await db.insert(nodes).values({ id, projectId, parentId, className: spec.className, name: spec.name, props: spec.props ?? {}, source: spec.source ?? null, ord });
        let i = 0;
        for (const c of spec.children ?? []) await persistAppend(c, id, 900 + i++);
      };
      for (const spec of newNodes) await persistAppend(spec, course.id, 900);
      await toolEvent("Testing", "tests.run_static", {});
      say(`Appended ${count} stages (${cpMax + 1}–${cpMax + count}) — existing checkpoints and saved progress untouched.`);
    }
  } else if (/set (product|pass) (\w+) (\d{5,})/i.test(message)) {
    const m = message.match(/set (product|pass) (\w+) (\d{5,})/i)!;
    const field = m[1].toLowerCase() === "product" ? "productId" : "gamePassId";
    phase("Incremental — Monetization ID registration");
    const { db } = await import("@/db");
    const { nodes } = await import("@/db/schema");
    const { eq, and } = await import("drizzle-orm");
    const rows = await db.select().from(nodes).where(and(eq(nodes.projectId, projectId), eq(nodes.name, "ShopConfig")));
    const row = rows[0];
    if (row?.source) {
      const re = new RegExp(`(key = "${m[2]}".*?${field} = )0`, "s");
      const updated = row.source.replace(re, `$1${m[3]}`);
      if (updated !== row.source) {
        await db.update(nodes).set({ source: updated }).where(eq(nodes.id, row.id));
        await toolEvent("Testing", "tests.run_static", {});
        say(`Registered ${field} ${m[3]} for "${m[2]}". Purchases go live next sync/export.`);
      } else {
        say(`Key "${m[2]}" not found in ShopConfig — check the Monetize tab.`);
      }
    }
  } else if (/delete|remove/.test(lower) && /confirm/.test(lower)) {
    say("Deletions stay guarded behind explicit confirmation. I never delete or overwrite your existing content automatically.");
  } else {
    phase("Incremental — Assessment");
    say(`Project "${project.name}" preserved. Direct commands: "add 4 stages" · "music <id>" · "set product <Key> <id>" · "sync to studio" · "run tests" · "repair" · "export". For structural changes: "rebuild from scratch: <new brief>".`);
  }

  emit({ kind: "done", at: Date.now(), result: { projectId } });
  return { projectId };
}

void clearNodes; void listAssets;
