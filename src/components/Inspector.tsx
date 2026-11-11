"use client";

import { useEffect, useMemo, useState } from "react";
import type { ProjectSnapshot, SnapshotNode } from "@/lib/types";
import {
  AlertTriangle, Braces, Cable, CheckCircle2, ChevronDown, ChevronRight,
  ClipboardList, Copy, Download, FileCode2, FlaskConical, Folder,
  FolderTree, Gem, KeyRound, Landmark, Loader2, Package, Play, Search,
  Store, Terminal, Wand2, XCircle,
} from "lucide-react";

export type InspectorTab = "plan" | "explorer" | "scripts" | "assets" | "money" | "tests" | "bridge" | "export";

const TABS: { id: InspectorTab; label: string; icon: React.ReactNode }[] = [
  { id: "plan", label: "Plan", icon: <ClipboardList className="size-3.5" /> },
  { id: "explorer", label: "Tree", icon: <FolderTree className="size-3.5" /> },
  { id: "scripts", label: "Luau", icon: <FileCode2 className="size-3.5" /> },
  { id: "assets", label: "Assets", icon: <Package className="size-3.5" /> },
  { id: "money", label: "Money", icon: <Store className="size-3.5" /> },
  { id: "tests", label: "QA", icon: <FlaskConical className="size-3.5" /> },
  { id: "bridge", label: "Bridge", icon: <Cable className="size-3.5" /> },
  { id: "export", label: "Export", icon: <Download className="size-3.5" /> },
];

interface InspectProps {
  snapshot: ProjectSnapshot | null;
  tab: InspectorTab;
  setTab: (t: InspectorTab) => void;
  mcpCall: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
  lastToolJson: string;
  onSend: (message: string) => void;
  projectId: string | null;
}

export default function Inspector({ snapshot, tab, setTab, mcpCall, lastToolJson, onSend, projectId }: InspectProps) {
  const [scriptId, setScriptId] = useState<string | null>(null);
  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* segmented tab control */}
      <div className="grid grid-cols-4 gap-1 border-b border-[var(--line)] bg-[rgba(7,9,15,0.5)] p-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-1 py-2 text-[10px] font-bold uppercase tracking-wide transition ${
              tab === t.id
                ? "bg-gradient-to-br from-[rgba(139,92,246,0.28)] to-[rgba(34,211,238,0.14)] text-white shadow-[inset_0_0_0_1px_rgba(139,92,246,0.4)]"
                : "text-[#5A6378] hover:bg-[rgba(139,92,246,0.07)] hover:text-[#C6CDDE]"
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!snapshot && tab !== "bridge" ? (
          <EmptyState />
        ) : (
          <>
            {tab === "plan" && snapshot && <PlanTab snapshot={snapshot} />}
            {tab === "explorer" && snapshot && <ExplorerTab snapshot={snapshot} onOpenScript={(id) => { setScriptId(id); setTab("scripts"); }} />}
            {tab === "scripts" && snapshot && <ScriptsTab snapshot={snapshot} scriptId={scriptId} setScriptId={setScriptId} projectId={projectId} />}
            {tab === "assets" && <AssetsTab snapshot={snapshot} projectId={projectId} />}
            {tab === "money" && snapshot && <MoneyTab snapshot={snapshot} onSend={onSend} />}
            {tab === "tests" && snapshot && <TestsTab snapshot={snapshot} mcpCall={mcpCall} />}
            {tab === "bridge" && <BridgeTab snapshot={snapshot} mcpCall={mcpCall} projectId={projectId} />}
            {tab === "export" && snapshot && <ExportTab snapshot={snapshot} mcpCall={mcpCall} lastToolJson={lastToolJson} projectId={projectId} />}
          </>
        )}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="grid h-full place-items-center p-10 text-center">
      <div>
        <div className="float-y mx-auto grid size-16 place-items-center rounded-3xl border border-[var(--line-strong)] bg-[rgba(139,92,246,0.08)]">
          <Wand2 className="size-7 text-[#A78BFA]" />
        </div>
        <p className="display mt-5 text-[13px] font-bold text-[#C6CDDE]">NO PROJECT YET</p>
        <p className="mx-auto mt-2 max-w-[260px] text-[11px] leading-relaxed text-[#5A6378]">
          Send a game brief — the plan, live instance tree, generated Luau, QA results and export report stream in here.
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Plan ------

function PlanTab({ snapshot }: { snapshot: ProjectSnapshot }) {
  const plan = snapshot.project.plan ?? [];
  const done = plan.filter((t) => t.status === "done").length;
  const pct = plan.length ? (done / plan.length) * 100 : 0;
  return (
    <div className="space-y-3.5 p-4">
      <div className="gcard p-4">
        <div className="flex items-center justify-between">
          <span className="mlabel">Development progress</span>
          <span className="mono text-[11px] font-bold text-[#C9B4FF]">{done}/{plan.length}</span>
        </div>
        <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#161B29]">
          <div className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] via-[#7C5CFF] to-[#22D3EE]" style={{ width: `${pct}%`, transition: "width 0.7s cubic-bezier(0.2,0.8,0.3,1)", boxShadow: "0 0 14px rgba(139,92,246,0.5)" }} />
        </div>
        <div className="mt-2 text-[10px] text-[#5A6378]">Progress reflects genuinely completed tool operations.</div>
      </div>

      <div className="relative space-y-0">
        <div className="absolute bottom-3 left-[15px] top-3 w-px bg-gradient-to-b from-[rgba(139,92,246,0.4)] to-transparent" />
        {plan.map((t) => (
          <div key={t.id} className="relative flex items-start gap-3 py-2 pl-1 pr-2">
            <span className={`relative z-10 grid size-8 shrink-0 place-items-center rounded-xl border ${
              t.status === "done" ? "border-[rgba(74,222,128,0.4)] bg-[rgba(74,222,128,0.08)]"
              : t.status === "running" ? "border-[rgba(139,92,246,0.5)] bg-[rgba(139,92,246,0.12)]"
              : t.status === "failed" ? "border-[rgba(255,107,107,0.4)] bg-[rgba(255,107,107,0.08)]"
              : "border-[var(--line)] bg-[rgba(17,21,31,0.8)]"
            }`}>
              {t.status === "done" ? <CheckCircle2 className="size-3.5 text-[#4ADE80]" />
                : t.status === "running" ? <Loader2 className="size-3.5 spin-slow text-[#A78BFA]" />
                : t.status === "failed" ? <XCircle className="size-3.5 text-[#FF6B6B]" />
                : <ChevronRight className="size-3.5 text-[#3A4358]" />}
            </span>
            <div className="min-w-0 pt-0.5">
              <div className="flex items-center gap-2 text-[12px] font-bold">{t.title}
                <span className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-[#49516B]">{t.phase}</span>
              </div>
              <div className="mt-0.5 text-[10px] leading-snug text-[#7C86A3]">{t.detail}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="gcard p-4">
        <div className="mlabel mb-2.5">Audit log — real executions</div>
        <div className="space-y-1">
          {snapshot.ops.slice(0, 14).map((o) => (
            <div key={o.id} className="flex items-center gap-2.5 rounded-md px-1.5 py-1 text-[10.5px] hover:bg-[rgba(139,92,246,0.05)]">
              <span className="size-1.5 rounded-full" style={{ background: o.status === "ok" ? "#4ADE80" : "#FF6B6B", boxShadow: `0 0 8px ${o.status === "ok" ? "#4ADE80" : "#FF6B6B"}` }} />
              <span className="mono text-[10.5px] text-[#C6CDDE]">{o.tool}</span>
              <span className="truncate text-[9px] uppercase tracking-wider text-[#49516B]">{o.phase}</span>
              <span className="ml-auto text-[9px] text-[#3A4358]">{new Date(o.createdAt).toLocaleTimeString()}</span>
            </div>
          ))}
          {snapshot.ops.length === 0 && <div className="px-1 text-[10px] text-[#49516B]">No tool executions yet.</div>}
        </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------- Explorer ----

const SERVICE_COLORS: Record<string, string> = {
  Workspace: "#4ADE80", ReplicatedStorage: "#22D3EE", ServerScriptService: "#F78C6C",
  ServerStorage: "#FFB020", StarterGui: "#F472B6", StarterPlayer: "#82AAFF",
  SoundService: "#C792EA", Lighting: "#FDE68A",
};

function ExplorerTab({ snapshot, onOpenScript }: { snapshot: ProjectSnapshot; onOpenScript: (id: string) => void }) {
  return (
    <div className="p-3.5">
      <div className="mb-2.5 flex items-center justify-between px-1">
        <span className="mlabel">Project explorer</span>
        <span className="mono rounded-md border border-[var(--line)] bg-[rgba(139,92,246,0.06)] px-1.5 py-0.5 text-[9px] text-[#9FA8C8]">{snapshot.counts.nodes} instances</span>
      </div>
      {snapshot.roots.length === 0 && <p className="px-1 text-[11px] text-[#5A6378]">Tree is empty until the first build lands.</p>}
      <div className="gcard gcard-flat p-2">
        {snapshot.roots.map((n) => <ExplorerNode key={n.id} node={n} depth={0} onOpenScript={onOpenScript} />)}
      </div>
    </div>
  );
}

function ExplorerNode({ node, depth, onOpenScript }: { node: SnapshotNode; depth: number; onOpenScript: (id: string) => void }) {
  const [open, setOpen] = useState(depth < 2);
  const service = depth === 0 ? String((node.props as Record<string, unknown>).__service ?? "") : "";
  const isScript = node.hasSource;
  const sc = SERVICE_COLORS[service];
  return (
    <div>
      <div
        className={`group flex cursor-pointer items-center gap-1.5 rounded-lg py-[4px] pr-2 transition hover:bg-[rgba(139,92,246,0.07)] ${depth > 0 ? "border-l border-[rgba(148,163,250,0.09)]" : ""}`}
        style={{ paddingLeft: depth * 13 + 5 }}
        onClick={() => (isScript ? onOpenScript(node.id) : setOpen(!open))}
      >
        {node.children.length > 0
          ? open ? <ChevronDown className="size-3 shrink-0 text-[#49516B]" /> : <ChevronRight className="size-3 shrink-0 text-[#49516B]" />
          : <span className="size-3 shrink-0" />}
        {node.className === "Folder" || node.className === "Model"
          ? <Folder className="size-3.5 shrink-0 text-[#7C86A3]" />
          : isScript
            ? <FileCode2 className="size-3.5 shrink-0 text-[#82AAFF]" />
            : <Braces className="size-3 shrink-0 text-[#3A4358]" />}
        <span className={`truncate text-[11.5px] ${isScript ? "text-[#9DBBFF]" : "text-[#C6CDDE]"}`}>{node.name}</span>
        {depth === 0 && service && (
          <span className="ml-1.5 shrink-0 rounded-md px-1.5 py-px text-[8px] font-bold uppercase tracking-wider" style={{ background: `${sc}1f`, color: sc }}>{service.replace("Storage", ".").replace("ScriptService", "Scripts")}</span>
        )}
        <span className="ml-auto shrink-0 text-[8.5px] text-[#3A4358] opacity-0 transition group-hover:opacity-100">{node.className}</span>
      </div>
      {open && node.children.map((c) => <ExplorerNode key={c.id} node={c} depth={depth + 1} onOpenScript={onOpenScript} />)}
    </div>
  );
}

// --------------------------------------------------------------- Scripts ----

const SCRIPT_CLASS_COLORS: Record<string, string> = { Script: "#4ADE80", LocalScript: "#82AAFF", ModuleScript: "#FFB020" };

function ScriptsTab({ snapshot, scriptId, setScriptId, projectId }: { snapshot: ProjectSnapshot; scriptId: string | null; setScriptId: (s: string | null) => void; projectId: string | null }) {
  const [source, setSource] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ name: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const open = async (id: string) => {
    setScriptId(id);
    setLoading(true);
    setSource(null);
    const res = await fetch(`/api/projects/${projectId}/script?nodeId=${id}`);
    const j = await res.json();
    setMeta(j);
    setSource(j.source ?? "");
    setLoading(false);
  };

  useEffect(() => {
    if (scriptId) void open(scriptId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = snapshot.scripts.find((s) => s.id === scriptId);

  return (
    <div className="flex h-full flex-col">
      <div className="max-h-[36%] shrink-0 overflow-y-auto border-b border-[var(--line)] p-3">
        <div className="mb-1.5 flex items-center justify-between px-1">
          <span className="mlabel">Generated Luau</span>
          <span className="mono text-[9px] text-[#49516B]">{snapshot.scripts.length} files</span>
        </div>
        {snapshot.scripts.map((s) => (
          <button
            key={s.id}
            onClick={() => void open(s.id)}
            className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] transition ${
              scriptId === s.id ? "bg-[rgba(139,92,246,0.14)] text-white shadow-[inset_0_0_0_1px_rgba(139,92,246,0.35)]" : "text-[#AEB7CB] hover:bg-[rgba(139,92,246,0.06)]"
            }`}
          >
            <FileCode2 className="size-3.5 shrink-0" style={{ color: SCRIPT_CLASS_COLORS[s.className] ?? "#82AAFF" }} />
            <span className="truncate">{s.path}</span>
            <span className="ml-auto mono shrink-0 text-[8.5px] text-[#49516B]">{s.lines} ln</span>
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {loading && <div className="p-6"><Loader2 className="size-4 spin-slow text-[#A78BFA]" /></div>}
        {!loading && source === null && (
          <div className="grid h-full place-items-center p-6 text-center text-[10.5px] text-[#49516B]">Select a file — sources are the real Luau that ships in the export.</div>
        )}
        {!loading && source !== null && (
          <div className="border-b border-[var(--line)]">
            <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-[var(--line)] bg-[#0A0D15] px-3 py-1.5 backdrop-blur">
              <span className="size-2 rounded-full" style={{ background: SCRIPT_CLASS_COLORS[current?.className ?? ""] ?? "#82AAFF" }} />
              <span className="mono text-[10px] font-semibold text-[#C6CDDE]">{meta?.name}.lua</span>
              <span className="text-[8.5px] uppercase tracking-wider text-[#49516B]">{current?.className}</span>
              <button
                className="ml-auto flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-0.5 text-[9px] text-[#8B93A7] hover:bg-[rgba(139,92,246,0.12)] hover:text-white"
                onClick={() => { void navigator.clipboard?.writeText(source); setCopied(true); setTimeout(() => setCopied(false), 1200); }}
              >
                {copied ? <CheckCircle2 className="size-3 text-[#4ADE80]" /> : <Copy className="size-3" />} {copied ? "copied" : "copy"}
              </button>
            </div>
            <LuaSource source={source} />
          </div>
        )}
      </div>
    </div>
  );
}

function LuaSource({ source }: { source: string }) {
  const lines = useMemo(() => source.split("\n"), [source]);
  return (
    <div className="bg-[#07090F] py-2">
      {lines.map((ln, i) => (
        <div key={i} className="flex">
          <span className="mono w-9 shrink-0 select-none pr-2.5 text-right text-[9.5px] leading-[1.72] text-[#2A3245]">{i + 1}</span>
          <code className="code-view flex-1 whitespace-pre pr-3 text-[11px] leading-[1.72]" dangerouslySetInnerHTML={{ __html: highlightLua(ln) || "&nbsp;" }} />
        </div>
      ))}
    </div>
  );
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function highlightLua(src: string): string {
  let html = escapeHtml(src);
  html = html.replace(/(--.*)$/g, "\x01C\x02$1\x03\x04");
  html = html.replace(/("(?:[^"\\]|\\.)*")/g, "\x01S\x02$1\x03\x04");
  html = html.replace(/\b(local|function|end|if|then|else|elseif|return|for|while|do|in|repeat|until|break|true|false|nil|and|or|not)\b/g, "\x01K\x02$1\x03\x04");
  html = html.replace(/\b(game|workspace|script|Instance|Enum|task|math|string|table|os|Vector3|CFrame|Color3|UDim2|UDim|NumberRange|NumberSequence|ColorSequence|warn|print|pcall|require|tostring|tonumber|pairs|ipairs)\b/g, "\x01B\x02$1\x03\x04");
  html = html.replace(/\b(\d+(?:\.\d+)?)\b/g, "\x01N\x02$1\x03\x04");
  return html
    .replace(/\x01C\x02/g, '<span class="cm-comment">')
    .replace(/\x01S\x02/g, '<span class="cm-string">')
    .replace(/\x01K\x02/g, '<span class="cm-keyword">')
    .replace(/\x01B\x02/g, '<span class="cm-builtin">')
    .replace(/\x01N\x02/g, '<span class="cm-number">')
    .replace(/\x03\x04/g, "</span>");
}

// ---------------------------------------------------------------- Assets ----

function AssetsTab({ snapshot, projectId }: { snapshot: ProjectSnapshot | null; projectId: string | null }) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<string>("");
  const [busy, setBusy] = useState(false);

  const search = async () => {
    if (!projectId || !query.trim()) return;
    setBusy(true);
    const res = await fetch(`/api/assets/search?projectId=${projectId}&query=${encodeURIComponent(query)}`);
    const j = await res.json();
    setResult(j.note ?? "");
    setBusy(false);
  };

  return (
    <div className="space-y-3.5 p-4">
      <div className="gcard p-4">
        <div className="mlabel mb-2.5 flex items-center gap-2"><Search className="size-3" /> Live Roblox catalog search</div>
        <div className="flex gap-1.5">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void search()}
            placeholder={projectId ? "medieval sword, race car, ambient music…" : "build a project first"}
            disabled={!projectId}
            className="flex-1 rounded-xl border border-[var(--line)] bg-[#07090F] px-3 py-2 text-[12px] outline-none transition placeholder:text-[#49516B] focus:border-[rgba(139,92,246,0.55)] focus:shadow-[0_0_0_3px_rgba(139,92,246,0.12)] disabled:opacity-40"
          />
          <button onClick={() => void search()} disabled={busy || !projectId} className="cta-glow rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#22D3EE] px-4 text-[11px] font-bold text-[#080A12] hover:brightness-110 disabled:opacity-30">
            {busy ? <Loader2 className="size-3.5 spin-slow" /> : "Go"}
          </button>
        </div>
        <p className="mt-2 text-[9.5px] leading-snug text-[#5A6378]">Results arrive live from Roblox web APIs with per-ID Economy verification. Synthetic IDs are never produced.</p>
        {result && <p className="mt-1.5 text-[10px] text-[#8B93A7]">{result}</p>}
      </div>

      <div className="space-y-1.5">
        {(snapshot?.assets ?? []).slice(0, 24).map((a) => (
          <div key={a.id} className="gcard gcard-flat flex items-center gap-3 px-3.5 py-2.5">
            <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${a.verified ? "bg-[rgba(74,222,128,0.1)]" : "bg-[rgba(90,99,120,0.12)]"}`}>
              <Gem className={`size-4 ${a.verified ? "text-[#4ADE80]" : "text-[#5A6378]"}`} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11.5px] font-semibold">{a.name || "Unnamed asset"}</div>
              <div className="truncate text-[9px] text-[#7C86A3]">
                {a.assetType} · {a.creator || "unknown"} · <span className="mono">id {a.assetId ?? "n/a"}</span>
              </div>
            </div>
            <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider ${a.verified ? "bg-[rgba(74,222,128,0.12)] text-[#4ADE80]" : "bg-[rgba(255,176,32,0.12)] text-[#FFB020]"}`}>
              {a.verified ? "verified" : "unchecked"}
            </span>
          </div>
        ))}
        {snapshot && snapshot.assets.length === 0 && (
          <p className="px-1 text-[11px] text-[#5A6378]">Nothing banked yet — builds search automatically during Phase 3, and you can search here any time.</p>
        )}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------- Money ----

function MoneyTab({ snapshot, onSend }: { snapshot: ProjectSnapshot; onSend: (m: string) => void }) {
  const report = snapshot.project.report as { monetizationActions?: string[] } | null;
  const [key, setKey] = useState("");
  const [id, setId] = useState("");
  const [kind, setKind] = useState<"product" | "pass">("product");
  return (
    <div className="space-y-3.5 p-4">
      <div className="gcard p-4 text-[11.5px] leading-relaxed text-[#AEB7CB]">
        <div className="mlabel mb-2 flex items-center gap-2"><Landmark className="size-3" /> Server-authoritative pipeline</div>
        Purchases are enforced by <span className="mono text-[#C9B4FF]">MarketplaceService.ProcessReceipt</span> on the server.
        Items ship with ID <span className="mono text-[#FFB020]">0</span> until registered — the server safely refuses unconfigured purchases.
      </div>
      <div className="gcard p-4">
        <div className="mlabel mb-2.5">Register a dashboard ID</div>
        <div className="flex gap-1.5">
          <select value={kind} onChange={(e) => setKind(e.target.value as "product" | "pass")} className="rounded-xl border border-[var(--line)] bg-[#07090F] px-2 py-2 text-[11px] outline-none focus:border-[rgba(139,92,246,0.55)]">
            <option value="product">Product</option>
            <option value="pass">Pass</option>
          </select>
          <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="Key · Coins500" className="w-[104px] rounded-xl border border-[var(--line)] bg-[#07090F] px-2.5 py-2 text-[11px] outline-none placeholder:text-[#49516B] focus:border-[rgba(139,92,246,0.55)]" />
          <input value={id} onChange={(e) => setId(e.target.value.replace(/\D/g, ""))} placeholder="Dashboard ID" className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[#07090F] px-2.5 py-2 text-[11px] outline-none placeholder:text-[#49516B] focus:border-[rgba(139,92,246,0.55)]" />
          <button
            onClick={() => { if (key && id) { onSend(`set ${kind} ${key} ${id}`); setKey(""); setId(""); } }}
            className="cta-glow rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#22D3EE] px-3.5 text-[11px] font-bold text-[#080A12] hover:brightness-110"
          >
            Set
          </button>
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="mlabel px-1">Required owner actions</div>
        {(report?.monetizationActions ?? []).map((a, i) => (
          <div key={i} className="flex items-start gap-2.5 rounded-xl border border-[rgba(255,176,32,0.22)] bg-[rgba(255,176,32,0.04)] px-3.5 py-2.5 text-[10.5px] leading-relaxed text-[#E8D9B8]">
            <AlertTriangle className="mt-px size-3.5 shrink-0 text-[#FFB020]" />
            {a}
          </div>
        ))}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------- Tests ----

function TestsTab({ snapshot, mcpCall }: { snapshot: ProjectSnapshot; mcpCall: InspectProps["mcpCall"] }) {
  const latest = snapshot.tests[0];
  const summary = latest?.summary as { stats?: { scripts: number; lines: number; errors: number; warnings: number; actions: number }; issues?: { severity: string; rule: string; where: string; message: string }[] } | undefined;
  const passed = latest?.status === "passed";
  const severityStyle = (s: string) =>
    s === "error"
      ? { border: "rgba(255,107,107,0.32)", bg: "rgba(255,107,107,0.05)", text: "#FFB3B3", dot: "#FF6B6B" }
      : s === "warning"
        ? { border: "rgba(255,176,32,0.28)", bg: "rgba(255,176,32,0.05)", text: "#E8D9B8", dot: "#FFB020" }
        : { border: "rgba(34,211,238,0.28)", bg: "rgba(34,211,238,0.05)", text: "#B8E6F2", dot: "#22D3EE" };
  return (
    <div className="space-y-3.5 p-4">
      {latest && summary?.stats && (
        <div className="gcard p-4">
          <div className="flex items-center gap-3">
            <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${passed ? "bg-[rgba(74,222,128,0.1)]" : "bg-[rgba(255,107,107,0.1)]"}`}>
              {passed ? <CheckCircle2 className="size-5 text-[#4ADE80]" /> : <XCircle className="size-5 text-[#FF6B6B]" />}
            </span>
            <div>
              <div className={`text-[13px] font-bold ${passed ? "text-[#4ADE80]" : "text-[#FF6B6B]"}`}>
                {passed ? "Clean build — zero blocking errors" : "Blocking errors detected"}
              </div>
              <div className="text-[9.5px] text-[#5A6378]">{new Date(latest.createdAt).toLocaleString()} · static engine · play-test via Bridge</div>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-5 gap-1.5 text-center">
            <MiniStat label="Scripts" value={summary.stats.scripts} />
            <MiniStat label="Lines" value={summary.stats.lines} />
            <MiniStat label="Errors" value={summary.stats.errors} tone="#FF6B6B" />
            <MiniStat label="Warn" value={summary.stats.warnings} tone="#FFB020" />
            <MiniStat label="Actions" value={summary.stats.actions} tone="#22D3EE" />
          </div>
        </div>
      )}
      <button onClick={() => void mcpCall("tests.run_static")} className="flex w-full items-center justify-center gap-2 rounded-xl border border-[rgba(34,211,238,0.4)] bg-[rgba(34,211,238,0.08)] px-3 py-2.5 text-[11.5px] font-bold uppercase tracking-wider text-[#7CD3EA] hover:bg-[rgba(34,211,238,0.16)]">
        <Play className="size-3.5" /> Run QA battery
      </button>
      <div className="space-y-1.5">
        {(summary?.issues ?? []).slice(0, 30).map((iss, i) => {
          const st = severityStyle(iss.severity);
          return (
            <div key={i} className="flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[10.5px] leading-relaxed" style={{ borderColor: st.border, background: st.bg, color: st.text }}>
              <span className="mt-1 size-1.5 shrink-0 rounded-full" style={{ background: st.dot, boxShadow: `0 0 8px ${st.dot}` }} />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="mono rounded bg-[rgba(255,255,255,0.05)] px-1.5 py-px text-[8px] font-bold uppercase tracking-wider">{iss.rule}</span>
                  <span className="truncate font-semibold">{iss.where}</span>
                </div>
                <div className="mt-0.5 opacity-85">{iss.message}</div>
              </div>
            </div>
          );
        })}
        {latest && (summary?.issues ?? []).length === 0 && (
          <p className="px-1 text-[11px] font-medium text-[#4ADE80]">Every check passed — Luau balance, remote wiring, containers, duplicates, graph integrity.</p>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Bridge ----

interface RobloxVerify {
  configured: boolean;
  source: string | null;
  fingerprint: string | null;
  authenticatedUser?: { id: number; name: string } | null;
  httpStatus?: number;
  reachable: boolean;
  error?: string;
  note: string;
}

function BridgeTab({ snapshot, mcpCall, projectId }: { snapshot: ProjectSnapshot | null; mcpCall: InspectProps["mcpCall"]; projectId: string | null }) {
  const [copied, setCopied] = useState(false);
  const [verify, setVerify] = useState<RobloxVerify | null>(null);
  const [verifying, setVerifying] = useState(false);
  useEffect(() => { void runVerify(); }, []);
  const runVerify = async () => {
    setVerifying(true);
    try {
      const res = await fetch("/api/roblox/verify");
      setVerify(await res.json());
    } catch { setVerify(null); }
    setVerifying(false);
  };
  const key = snapshot?.project.connectionKey ?? "";
  const status = snapshot?.studio.status ?? "disconnected";
  const connected = status === "connected";
  const tone = connected ? "#4ADE80" : status === "busy" ? "#FFB020" : "#FF6B6B";
  return (
    <div className="space-y-3.5 p-4">
      <div className="gcard overflow-hidden p-4">
        <div className="flex items-center justify-between">
          <span className="mlabel">Roblox Studio connector</span>
          <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: tone }}>
            <span className={`size-1.5 rounded-full ${connected ? "pulse-dot" : ""}`} style={{ background: tone, boxShadow: `0 0 12px ${tone}` }} />
            {status}
          </span>
        </div>
        {snapshot?.studio.placeName && <div className="mono mt-1.5 text-[9.5px] text-[#7C86A3]">place “{snapshot.studio.placeName}” · plugin v{snapshot.studio.pluginVersion}</div>}
        <div className="relative mt-4 space-y-2.5">
          <div className="absolute bottom-2.5 left-[11px] top-2.5 w-px bg-gradient-to-b from-[rgba(139,92,246,0.5)] to-transparent" />
          <Step n={1}>Enable <b className="text-[#DDE3F2]">Game Settings → Security → Studio Access to API Services</b>.</Step>
          <Step n={2}>
            {projectId
              ? <a className="font-semibold text-[#C9B4FF] underline decoration-dotted underline-offset-2" href={`/api/plugin?projectId=${projectId}`} download>Download AIStudioConnector.lua</a>
              : "Download AIStudioConnector.lua (create a project first)"}
            {" — "}drop it in your Plugins folder.
          </Step>
          <Step n={3}>Restart Studio, open your place, click the <b className="text-[#DDE3F2]">AI STUDIO</b> toolbar button.</Step>
          <Step n={4}>Hit <b className="text-[#DDE3F2]">Sync into Studio</b> — the tree assembles in batches. Only <span className="mono">AIS_SYNC</span>-tagged instances are ever managed.</Step>
        </div>
        {snapshot && (
          <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-lg border border-[rgba(74,222,128,0.25)] bg-[rgba(74,222,128,0.05)] px-1 py-1.5">
              <div className="text-[12.5px] font-bold leading-none text-[#4ADE80]">{snapshot.studio.acked}</div>
              <div className="mt-0.5 text-[7.5px] font-semibold uppercase tracking-[0.14em] text-[#5A6378]">ACKed</div>
            </div>
            <div className="rounded-lg border border-[rgba(255,176,32,0.25)] bg-[rgba(255,176,32,0.05)] px-1 py-1.5">
              <div className="text-[12.5px] font-bold leading-none text-[#FFB020]">{snapshot.studio.queued}</div>
              <div className="mt-0.5 text-[7.5px] font-semibold uppercase tracking-[0.14em] text-[#5A6378]">Queued</div>
            </div>
            <div className="rounded-lg border border-[rgba(255,107,107,0.25)] bg-[rgba(255,107,107,0.05)] px-1 py-1.5">
              <div className="text-[12.5px] font-bold leading-none text-[#FF6B6B]">{snapshot.studio.ackErrors}</div>
              <div className="mt-0.5 text-[7.5px] font-semibold uppercase tracking-[0.14em] text-[#5A6378]">Errors</div>
            </div>
          </div>
        )}
        <p className="mt-2 text-[9px] leading-snug text-[#5A6378]">A sync only counts when the plugin confirms real creation inside Studio — never when queued.</p>
      </div>

      {/* Existing Roblox Open Cloud API key — verification only, never modified */}
      <div className="gcard p-4">
        <div className="flex items-center justify-between">
          <span className="mlabel flex items-center gap-2"><Landmark className="size-3" /> Roblox Open Cloud key</span>
          <button onClick={() => void runVerify()} disabled={verifying} className="rounded-md border border-[var(--line)] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#7C86A3] hover:text-white disabled:opacity-50">
            {verifying ? <Loader2 className="size-3 spin-slow" /> : "Re-test"}
          </button>
        </div>
        {!verify && <div className="mt-2 text-[10px] text-[#5A6378]">Checking server environment…</div>}
        {verify && (
          <div className="mt-2 space-y-1.5 text-[10.5px] leading-relaxed text-[#AEB7CB]">
            <div className="flex items-center gap-2">
              <span className={`size-1.5 rounded-full ${verify.configured && verify.reachable && !verify.error ? "bg-[#4ADE80]" : verify.configured ? "bg-[#FFB020]" : "bg-[#5A6378]"}`} />
              <span className="font-semibold">{verify.configured ? (verify.error ? "Configured — rejected by Roblox" : verify.reachable ? "Configured & reachable" : "Configured — network unreachable") : "Not configured"}</span>
              {verify.fingerprint && <span className="mono text-[9px] text-[#5A6378]">{verify.fingerprint}</span>}
            </div>
            {verify.authenticatedUser && <div className="mono text-[9.5px] text-[#7CD3EA]">authenticated as @{verify.authenticatedUser.name} (id {verify.authenticatedUser.id})</div>}
            {verify.error && <div className="text-[#FFB020]">{verify.error}</div>}
            <div className="text-[9.5px] text-[#5A6378]">{verify.note}</div>
            <div className="text-[8.5px] uppercase tracking-[0.14em] text-[#3A4358]">Configuration is preserved as-is · secret never leaves the server</div>
          </div>
        )}
      </div>

      <div className="gcard p-4">
        <div className="mlabel mb-2 flex items-center gap-2"><KeyRound className="size-3" /> Connection key</div>
        <div className="flex items-center gap-1.5">
          <code className="mono min-w-0 flex-1 truncate rounded-xl border border-[var(--line)] bg-[#07090F] px-3 py-2 text-[10.5px] text-[#C9B4FF]">{key || "build a project to mint a key"}</code>
          <button
            onClick={() => { if (key) { void navigator.clipboard?.writeText(key); setCopied(true); setTimeout(() => setCopied(false), 1200); } }}
            className="grid size-9 shrink-0 place-items-center rounded-xl border border-[var(--line)] text-[#8B93A7] hover:border-[rgba(139,92,246,0.45)] hover:text-white"
          >
            {copied ? <CheckCircle2 className="size-3.5 text-[#4ADE80]" /> : <Copy className="size-3.5" />}
          </button>
        </div>
      </div>

      <div className="gcard p-4">
        <div className="mlabel mb-2 flex items-center gap-2"><Terminal className="size-3" /> Studio output — live</div>
        <div className="mono max-h-44 overflow-y-auto rounded-xl border border-[var(--line)] bg-[#07090F] p-3 text-[9.5px] leading-relaxed">
          {(snapshot?.studio.output ?? []).slice(-30).map((l, i) => (
            <div key={i} className={l.type === "MessageError" ? "text-[#FF8A8A]" : l.type === "MessageWarning" ? "text-[#FFD9A0]" : "text-[#8B93A7]"}>
              <span className="text-[#2A3245]">{l.at} </span>{l.text}
            </div>
          ))}
          {(snapshot?.studio.output ?? []).length === 0 && <div className="text-[#2A3245]">Output lines stream here from the plugin via LogService…</div>}
        </div>
        {projectId && (
          <button onClick={() => void mcpCall("tests.run_playtest")} className="mt-2.5 w-full rounded-xl border border-[var(--line)] px-3 py-2 text-[10.5px] font-semibold uppercase tracking-wider text-[#AEB7CB] hover:border-[rgba(139,92,246,0.45)] hover:text-white">
            Request guided play-test
          </button>
        )}
      </div>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="relative flex items-start gap-3 pl-0.5">
      <span className="z-10 grid size-6 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#22D3EE] text-[9.5px] font-bold text-[#080A12]">{n}</span>
      <span className="text-[10.5px] leading-relaxed text-[#8B93A7]">{children}</span>
    </div>
  );
}

// ---------------------------------------------------------------- Export ----

function ExportTab({ snapshot, mcpCall, lastToolJson, projectId }: { snapshot: ProjectSnapshot; mcpCall: InspectProps["mcpCall"]; lastToolJson: string; projectId: string | null }) {
  const report = snapshot.project.report as { counts?: { instances: number; parts: number; scripts: number }; export?: { stats?: { bytes: number; items: number } } | null; buildNotes?: string[]; title?: string; genre?: string } | null;
  const [meshBusy, setMeshBusy] = useState(false);
  return (
    <div className="space-y-3.5 p-4">
      <div className="gcard overflow-hidden p-4">
        <div className="mlabel">Verified deliverable</div>
        <div className="display mt-1 text-[16px] font-bold leading-tight">{report?.title ?? snapshot.project.name}</div>
        <div className="mt-1 text-[9.5px] uppercase tracking-[0.16em] text-[#5A6378]">{snapshot.project.genre} · {snapshot.project.style}</div>
        <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
          <MiniStat label="Instances" value={report?.counts?.instances ?? snapshot.counts.nodes} />
          <MiniStat label="Parts" value={report?.counts?.parts ?? snapshot.counts.parts} />
          <MiniStat label="Scripts" value={report?.counts?.scripts ?? snapshot.counts.scripts} />
        </div>
        {report?.export?.stats && (
          <div className="mono mt-2.5 rounded-lg border border-[var(--line)] bg-[#07090F] px-2.5 py-1.5 text-[9.5px] text-[#7C86A3]">
            {(report.export.stats.bytes / 1024).toFixed(0)} KB · {report.export.stats.items} items · tag-balanced · escape-audited
          </div>
        )}
        {projectId && (
          <a
            href={`/api/export?kind=rbxlx&projectId=${projectId}`}
            className="cta-glow mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#7C5CFF] to-[#22D3EE] px-3 py-3 text-[12px] font-bold uppercase tracking-wider text-[#080A12] hover:brightness-110"
          >
            <Download className="size-4" strokeWidth={2.5} /> Download .rbxlx
          </a>
        )}
        <p className="mt-2 text-[9.5px] leading-snug text-[#5A6378]">Opens directly in Roblox Studio (File → Open). Dashboard product IDs and music IDs are the only owner-side steps.</p>
      </div>

      <div className="gcard p-4">
        <div className="mlabel mb-2">Build notes</div>
        <ul className="space-y-1.5">
          {(report?.buildNotes ?? []).map((n, i) => (
            <li key={i} className="flex items-start gap-2 text-[10.5px] leading-relaxed text-[#AEB7CB]">
              <CheckCircle2 className="mt-px size-3.5 shrink-0 text-[#4ADE80]" /> {n}
            </li>
          ))}
        </ul>
      </div>

      <div className="gcard p-4">
        <div className="mlabel mb-2.5">Mesh generator · OBJ</div>
        <div className="grid grid-cols-4 gap-1.5">
          {["rock", "crystal", "wedge", "tree"].map((k) => (
            <button
              key={k}
              disabled={meshBusy || !projectId}
              onClick={async () => { setMeshBusy(true); await mcpCall("mesh.generate", { kind: k }); setMeshBusy(false); }}
              className="rounded-xl border border-[var(--line)] px-2 py-2 text-[10px] font-semibold capitalize text-[#AEB7CB] hover:border-[rgba(139,92,246,0.45)] hover:bg-[rgba(139,92,246,0.09)] hover:text-white disabled:opacity-40"
            >
              {meshBusy ? <Loader2 className="mx-auto size-3.5 spin-slow" /> : k}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[9px] text-[#5A6378]">Real geometry written to a downloadable OBJ — see tool output for the link.</p>
      </div>

      {lastToolJson && (
        <div className="gcard p-3.5">
          <div className="mlabel mb-2">Last tool output</div>
          <pre className="mono max-h-48 overflow-auto rounded-xl border border-[var(--line)] bg-[#07090F] p-3 text-[9.5px] leading-relaxed text-[#8B93A7]">{lastToolJson}</pre>
        </div>
      )}
    </div>
  );
}

function MiniStat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-lg border border-[var(--line)] bg-[rgba(139,92,246,0.05)] px-1 py-1.5">
      <div className="text-[12.5px] font-bold leading-none" style={{ color: tone }}>{value}</div>
      <div className="mt-0.5 text-[7.5px] font-semibold uppercase tracking-[0.14em] text-[#5A6378]">{label}</div>
    </div>
  );
}
