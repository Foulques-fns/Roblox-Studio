// Static QA engine: parses every generated Luau source and cross-checks the
// instance graph. Findings are real — this never fabricates pass results.

export interface Issue {
  severity: "error" | "warning" | "action";
  rule: string;
  where: string;
  message: string;
}

export interface ScriptRecord {
  path: string; // e.g. ServerScriptService/SimService
  className: string;
  source: string;
}

export interface TreeNode {
  id: string;
  parentId: string | null;
  className: string;
  name: string;
  props: Record<string, unknown>;
}

export interface AnalysisResult {
  ok: boolean;
  issues: Issue[];
  stats: {
    scripts: number;
    lines: number;
    errors: number;
    warnings: number;
    actions: number;
    remotes: string[];
  };
}

const SCRIPT_CLASSES = new Set(["Script", "LocalScript", "ModuleScript"]);

function stripLuau(src: string): string {
  // remove long strings, quoted strings and comments for structural counting
  let s = src.replace(/\[\[([\s\S]*?)\]\]/g, " ");
  s = s.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  s = s.replace(/'(?:[^'\\]|\\.)*'/g, "''");
  s = s.replace(/--[^\n]*/g, " ");
  return s;
}

const countWord = (s: string, w: string): number => (s.match(new RegExp(`\\b${w}\\b`, "g")) ?? []).length;

export function luauBalance(src: string): { ok: boolean; detail: string } {
  const s = stripLuau(src);
  // Correct Luau block accounting:
  //  - each 'if'/'elseif' contributes a 'then', but only 'if' opens a block
  //  - for/while blocks use 'do' (so their 'do' is already counted by the loop word)
  //  - 'repeat' closes with 'until'
  const functions = countWord(s, "function");
  const thens = countWord(s, "then");
  const elseifs = countWord(s, "elseif");
  const fors = countWord(s, "for");
  const whiles = countWord(s, "while");
  const dos = countWord(s, "do");
  const repeats = countWord(s, "repeat");
  const ends = countWord(s, "end");
  const untils = countWord(s, "until");
  const ifBlocks = thens - elseifs;
  const bareDos = dos - fors - whiles;
  const opens = functions + ifBlocks + fors + whiles + bareDos + repeats;
  const closes = ends + untils;
  if (opens !== closes) return { ok: false, detail: `unbalanced blocks: ${opens} openers vs ${closes} closers` };
  const parens = (s.match(/[()]/g) ?? []).reduce((acc, ch) => (ch === "(" ? acc + 1 : acc - 1), 0);
  if (parens !== 0) return { ok: false, detail: `unbalanced parens (${parens})` };
  const braces = (s.match(/[{}]/g) ?? []).reduce((acc, ch) => (ch === "{" ? acc + 1 : acc - 1), 0);
  if (braces !== 0) return { ok: false, detail: `unbalanced braces (${braces})` };
  return { ok: true, detail: "balanced" };
}

const DEPRECATED: { re: RegExp; name: string; fix: string }[] = [
  { re: /(^|[^.\w])wait\s*\(/, name: "deprecated-wait", fix: "use task.wait()" },
  { re: /(^|[^.\w])spawn\s*\(/, name: "deprecated-spawn", fix: "use task.spawn()" },
  { re: /game\.Workspace\b/, name: "workspace-alias", fix: "use the 'workspace' global" },
];

export function analyzeProject(scripts: ScriptRecord[], nodes: TreeNode[]): AnalysisResult {
  const issues: Issue[] = [];

  // ---- Luau checks ----
  let lines = 0;
  for (const sc of scripts) {
    lines += sc.source.split("\n").length;
    const bal = luauBalance(sc.source);
    if (!bal.ok) {
      issues.push({ severity: "error", rule: "luau-balance", where: sc.path, message: bal.detail });
    }
    const stripped = stripLuau(sc.source);
    for (const dep of DEPRECATED) {
      if (dep.re.test(stripped)) {
        issues.push({ severity: "warning", rule: dep.name, where: sc.path, message: dep.fix });
      }
    }
    // wrong container checks
    if (sc.className === "LocalScript" && sc.path.startsWith("ServerScriptService")) {
      issues.push({ severity: "error", rule: "container", where: sc.path, message: "LocalScript placed in ServerScriptService (never runs)" });
    }
    if (sc.className === "Script" && (sc.path.startsWith("StarterGui") || sc.path.startsWith("StarterPlayer"))) {
      issues.push({ severity: "error", rule: "container", where: sc.path, message: "server Script under starter containers never runs" });
    }
  }

  // ---- graph checks ----
  const byParent = new Map<string | null, TreeNode[]>();
  for (const n of nodes) {
    const arr = byParent.get(n.parentId) ?? [];
    arr.push(n);
    byParent.set(n.parentId, arr);
  }
  // Duplicate identity only matters for name-addressed classes (scripts, remotes,
  // values, modules). Dozens of "Tree"/"Wall" models in a forest are legitimate.
  const IDENTITY_CLASSES = new Set(["Script", "LocalScript", "ModuleScript", "RemoteEvent", "RemoteFunction", "BindableEvent", "BindableFunction", "IntValue", "StringValue", "BoolValue", "NumberValue"]);
  for (const [parent, arr] of byParent) {
    if (parent === null) continue;
    const seen = new Map<string, number>();
    for (const n of arr) {
      if (!IDENTITY_CLASSES.has(n.className)) continue;
      const k = n.className + "::" + n.name;
      seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    for (const [k, c] of seen) {
      if (c > 1) {
        const parentNode = nodes.find((n) => n.id === parent);
        issues.push({ severity: "error", rule: "duplicate-sibling", where: `${parentNode?.name ?? parent}/${k.split("::")[1]}`, message: `${c} siblings share class+name (${k.split("::")[0]})` });
      }
    }
  }
  const ids = new Set(nodes.map((n) => n.id));
  for (const n of nodes) {
    if (n.parentId && !ids.has(n.parentId)) {
      issues.push({ severity: "error", rule: "orphan", where: n.name, message: "node parentId points to a missing node" });
    }
  }

  // ---- remote wiring ----
  const remoteNames = new Set<string>();
  const remotesFolder = nodes.find((n) => n.name === "Remotes" && n.className === "Folder");
  if (remotesFolder) {
    for (const n of nodes) if (n.parentId === remotesFolder.id) remoteNames.add(n.name);
  }
  const usedRemotes = new Set<string>();
  const remoteCall = /(?:Remotes|RemoteService)\.(?:onEvent|onInvoke|fireServer|fireClient|fireAll|event|func)\(\s*"([A-Za-z0-9_]+)"/g;
  for (const sc of scripts) {
    let m: RegExpExecArray | null;
    while ((m = remoteCall.exec(sc.source))) {
      usedRemotes.add(m[1]);
      if (!remoteNames.has(m[1])) {
        issues.push({ severity: "error", rule: "missing-remote", where: sc.path, message: `remote "${m[1]}" used in code but missing under ReplicatedStorage/Remotes` });
      }
    }
  }

  // ---- monetization readiness ----
  const shopConfig = scripts.find((s) => s.path.endsWith("ShopConfig"));
  if (shopConfig) {
    const zeroProducts = (shopConfig.source.match(/productId = 0/g) ?? []).length;
    const zeroPasses = (shopConfig.source.match(/gamePassId = 0/g) ?? []).length;
    if (zeroProducts + zeroPasses > 0) {
      issues.push({
        severity: "action",
        rule: "monetization-ids",
        where: "ReplicatedStorage/ShopConfig",
        message: `${zeroProducts} developer product(s) and ${zeroPasses} game pass(es) need real IDs from the Roblox Creator Dashboard (server refuses unconfigured purchases safely)`,
      });
    }
  }

  // ---- audio readiness ----
  for (const n of nodes) {
    if (n.className === "Sound" && (!n.props?.soundId || String(n.props.soundId).length === 0)) {
      issues.push({
        severity: "action",
        rule: "audio-ids",
        where: n.name,
        message: `"${n.name}" has no SoundId yet — search the real Roblox catalog via the Assets panel and paste a verified asset id`,
      });
    }
  }

  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.filter((i) => i.severity === "warning").length;
  const actions = issues.filter((i) => i.severity === "action").length;
  return {
    ok: errors === 0,
    issues,
    stats: { scripts: scripts.length, lines, errors, warnings, actions, remotes: [...remoteNames] },
  };
}
