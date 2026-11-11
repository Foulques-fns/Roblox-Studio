"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProjectSnapshot, StreamEvent } from "@/lib/types";
import ChatPanel, { type ChatItem } from "@/components/ChatPanel";
import Inspector, { type InspectorTab } from "@/components/Inspector";
import {
  Cable, ChevronsLeft, Cpu, Download, FlaskConical, Gamepad2, Plus, RefreshCw, Zap,
} from "lucide-react";

let eventSeq = 0;

export default function StudioApp() {
  const [projectId, setProjectId] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<ProjectSnapshot | null>(null);
  const [items, setItems] = useState<ChatItem[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [tab, setTab] = useState<InspectorTab>("plan");
  const [lastToolJson, setLastToolJson] = useState<string>("");
  const [toolCount, setToolCount] = useState(11);
  const [syncSpin, setSyncSpin] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [historySeeded, setHistorySeeded] = useState<string | null>(null);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("ais_project") : null;
    if (saved) setProjectId(saved);
    fetch("/api/mcp").then((r) => r.json()).then((j) => { if (Array.isArray(j.tools)) setToolCount(j.tools.length); }).catch(() => {});
  }, []);

  const refresh = useCallback(async (pid: string) => {
    try {
      const res = await fetch(`/api/projects/${pid}/snapshot`, { cache: "no-store" });
      if (res.ok) {
        const snap: ProjectSnapshot = await res.json();
        setSnapshot(snap);
        // restore conversation history once per project load
        if (historySeeded !== pid && items.length === 0 && snap.messages.length > 0) {
          setHistorySeeded(pid);
          setItems(snap.messages.map((m, i) => ({ id: 100000 + i, kind: m.role === "user" ? "user" : "thought", text: m.content }) as ChatItem));
        }
      }
    } catch { /* offline */ }
  }, [historySeeded, items.length]);

  useEffect(() => {
    if (!projectId) return;
    localStorage.setItem("ais_project", projectId);
    refresh(projectId);
    const t = setInterval(() => refresh(projectId), 5000);
    return () => clearInterval(t);
  }, [projectId, refresh]);

  const send = useCallback(async (message: string) => {
    if (streaming || !message.trim()) return;
    setStreaming(true);
    setItems((prev) => [...prev, { id: ++eventSeq, kind: "user", text: message }]);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, message }),
      });
      if (!res.body) throw new Error("no stream");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let builtProject: string | null = projectId;
      const pendingTools = new Map<string, number>();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          let ev: StreamEvent;
          try { ev = JSON.parse(line); } catch { continue; }
          if (ev.kind === "tool_call") {
            const id = ++eventSeq;
            pendingTools.set((ev.tool ?? "") + "|" + (ev.phase ?? ""), id);
            setItems((prev) => [...prev, { id, kind: "tool", tool: ev.tool, args: ev.args, phase: ev.phase, pending: true }]);
          } else if (ev.kind === "tool_result") {
            const key = (ev.tool ?? "") + "|" + (ev.phase ?? "");
            const matchId = pendingTools.get(key);
            setItems((prev) => prev.map((it) => (it.id === matchId ? { ...it, pending: false, ok: ev.ok, result: ev.result } : it)));
          } else if (ev.kind === "phase") {
            setItems((prev) => [...prev, { id: ++eventSeq, kind: "phase", text: ev.text ?? "" }]);
          } else if (ev.kind === "thought") {
            setItems((prev) => [...prev, { id: ++eventSeq, kind: "thought", text: ev.text ?? "" }]);
          } else if (ev.kind === "error") {
            setItems((prev) => [...prev, { id: ++eventSeq, kind: "error", text: ev.text ?? "unknown error" }]);
          } else if (ev.kind === "done") {
            builtProject = (ev.result?.projectId as string) ?? builtProject;
          }
        }
      }
      if (builtProject) {
        setProjectId(builtProject);
        await refresh(builtProject);
      }
    } catch (err) {
      setItems((prev) => [...prev, { id: ++eventSeq, kind: "error", text: err instanceof Error ? err.message : "stream failed" }]);
    } finally {
      setStreaming(false);
      if (projectId) refresh(projectId);
    }
  }, [projectId, streaming, refresh]);

  const mcpCall = useCallback(async (name: string, args: Record<string, unknown> = {}) => {
    if (!projectId) return null;
    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-project-id": projectId },
        body: JSON.stringify({ jsonrpc: "2.0", id: Math.floor(Math.random() * 1e6), method: "tools/call", params: { name, arguments: args } }),
      });
      const json = await res.json();
      const text = json?.result?.content?.[0]?.text ?? JSON.stringify(json);
      setLastToolJson(typeof text === "string" ? text : JSON.stringify(text, null, 2));
      await refresh(projectId);
      return json;
    } catch (err) {
      setLastToolJson("tool call failed: " + String(err));
      return null;
    }
  }, [projectId, refresh]);

  const newProject = useCallback(() => {
    localStorage.removeItem("ais_project");
    setProjectId(null);
    setSnapshot(null);
    setItems([]);
    setTab("plan");
    setHistorySeeded(null);
  }, []);

  const studioStatus = snapshot?.studio.status ?? "disconnected";
  const queued = snapshot?.counts.queuedForStudio ?? 0;
  const plan = snapshot?.project.plan ?? [];
  const planDone = plan.filter((t) => t.status === "done").length;
  const planPct = plan.length ? Math.round((planDone / plan.length) * 100) : 0;

  return (
    <div className="relative flex h-screen w-full overflow-hidden bg-[#05060B]">
      {/* ambient stage */}
      <div className="bg-grid absolute inset-0" />
      <div className="orb orb-a" style={{ width: 620, height: 420, left: "-8%", top: "-14%", background: "rgba(139,92,246,0.20)" }} />
      <div className="orb orb-b" style={{ width: 520, height: 380, right: "-6%", top: "2%", background: "rgba(34,211,238,0.10)" }} />
      <div className="orb orb-a" style={{ width: 420, height: 320, left: "38%", bottom: "-18%", background: "rgba(244,114,182,0.06)", animationDelay: "-6s" }} />
      <div className="noise-overlay" />
      <div className="vignette" />

      {/* ---------------- Left rail ---------------- */}
      <aside className="relative z-10 flex w-[292px] shrink-0 flex-col border-r border-[var(--line)] bg-[rgba(7,9,15,0.72)] backdrop-blur-xl">
        <div className="border-b border-[var(--line)] px-5 pb-5 pt-6">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="badge-ring grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-[#8B5CF6] via-[#7C5CFF] to-[#22D3EE]">
                <Gamepad2 className="size-6 text-[#080A12]" strokeWidth={2.3} />
              </div>
              <div className="pulse-dot absolute -right-0.5 -top-0.5 size-2 rounded-full bg-[#4ADE80]" style={{ boxShadow: "0 0 10px #4ADE80" }} />
            </div>
            <div>
              <div className="display text-[12.5px] font-bold leading-tight tracking-[0.06em]">ROBLOX<br />AI STUDIO</div>
              <div className="mt-1 text-[9px] font-medium tracking-[0.28em] text-[#5A6378]">AUTONOMOUS DEV</div>
            </div>
          </div>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4">
          <StatusCard
            icon={<Cpu className="size-3.5 text-[#A78BFA]" />}
            label="MCP Server"
            value="Online"
            tone="#4ADE80"
            detail={`${toolCount} tools · JSON-RPC 2024-11-05`}
          />
          <StatusCard
            icon={<Cable className="size-3.5 text-[#22D3EE]" />}
            label="Roblox Studio"
            value={studioStatus === "connected" ? "Connected" : studioStatus === "busy" ? "Busy" : "Disconnected"}
            tone={studioStatus === "connected" ? "#4ADE80" : studioStatus === "busy" ? "#FFB020" : "#FF6B6B"}
            detail={studioStatus === "connected" ? `plugin v${snapshot?.studio.pluginVersion ?? "1"} linked` : queued > 0 ? `${queued} ops queued` : "connector idle"}
          />

          {snapshot && (
            <div className="gcard gcard-flat p-4">
              <div className="mlabel">Active project</div>
              <div className="mt-1.5 text-[14.5px] font-bold leading-snug">{snapshot.project.name}</div>
              <div className="mt-2 flex flex-wrap gap-1">
                {[snapshot.project.genre, snapshot.project.style, snapshot.project.scale].map((t) => (
                  <span key={t} className="rounded-md border border-[var(--line)] bg-[rgba(139,92,246,0.08)] px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-[#9FA8C8]">{t}</span>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-3">
                <ProgressRing pct={planPct} />
                <div className="grid flex-1 grid-cols-3 gap-1.5 text-center">
                  <MiniStat label="Nodes" value={snapshot.counts.nodes} />
                  <MiniStat label="Scripts" value={snapshot.counts.scripts} />
                  <MiniStat label="Parts" value={snapshot.counts.parts} />
                </div>
              </div>
              <div className="mt-2.5 text-[9.5px] text-[#5A6378]">{planPct}% of plan executed — real completed ops</div>
            </div>
          )}

          <div>
            <div className="mlabel mb-1.5 px-1">Nav</div>
            <nav className="space-y-0.5">
              <RailButton icon={<Zap className="size-3.5" />} label="Studio Bridge" hint="plugin link" onClick={() => setTab("bridge")} />
              <RailButton icon={<Download className="size-3.5" />} label="Export .rbxlx" hint="verified file" onClick={() => setTab("export")} />
              <RailButton icon={<FlaskConical className="size-3.5" />} label="QA & Testing" hint="static battery" onClick={() => setTab("tests")} />
            </nav>
          </div>
        </div>

        <div className="space-y-2 border-t border-[var(--line)] p-4">
          {snapshot && (
            <button
              onClick={async () => { setSyncSpin(true); await mcpCall("studio.queue_build"); setSyncSpin(false); }}
              className="cta-glow flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#7C5CFF] to-[#22D3EE] px-3 py-2.5 text-[12px] font-bold text-[#080A12] hover:brightness-110"
            >
              <RefreshCw className={`size-4 ${syncSpin ? "spin-slow" : ""}`} strokeWidth={2.5} /> Sync into Studio
            </button>
          )}
          <button
            onClick={newProject}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] px-3 py-2 text-[11px] font-medium text-[#8B93A7] hover:border-[rgba(139,92,246,0.45)] hover:text-white"
          >
            <Plus className="size-3.5" /> New project
          </button>
          <div className="pt-1 text-center text-[9px] tracking-[0.2em] text-[#3A4358]">PIPELINE v1 · ZERO FABRICATED ASSETS</div>
        </div>
      </aside>

      {/* ---------------- Center: console ---------------- */}
      <main className="relative z-10 flex min-w-0 flex-1 flex-col">
        <ChatPanel
          items={items} streaming={streaming} onSend={send}
          hasProject={!!projectId} projectName={snapshot?.project.name}
          panelOpen={panelOpen} onTogglePanel={() => setPanelOpen(!panelOpen)}
        />
      </main>

      {/* ---------------- Right: inspector (collapsible — the chat keeps the stage) ---------------- */}
      {panelOpen ? (
        <section className="relative z-10 flex w-[452px] shrink-0 flex-col border-l border-[var(--line)] bg-[rgba(7,9,15,0.66)] backdrop-blur-xl">
          <Inspector
            snapshot={snapshot}
            tab={tab}
            setTab={setTab}
            mcpCall={mcpCall}
            lastToolJson={lastToolJson}
            onSend={send}
            projectId={projectId}
          />
        </section>
      ) : (
        <button
          onClick={() => setPanelOpen(true)}
          title="Open inspector"
          className="relative z-10 flex w-12 shrink-0 flex-col items-center justify-center gap-2 border-l border-[var(--line)] bg-[rgba(7,9,15,0.66)] text-[#5A6378] backdrop-blur-xl hover:text-white"
        >
          <ChevronsLeft className="size-4" />
          <span className="text-[8.5px] font-bold uppercase tracking-[0.2em]" style={{ writingMode: "vertical-rl" }}>Inspector</span>
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function StatusCard({ icon, label, value, tone, detail }: { icon: React.ReactNode; label: string; value: string; tone: string; detail: string }) {
  return (
    <div className="gcard gcard-flat p-3.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7C86A3]">
          {icon} {label}
        </div>
        <span className="relative flex size-2">
          <span className="absolute inline-flex h-full w-full rounded-full opacity-50" style={{ background: tone, animation: "pulseDot 1.7s ease-in-out infinite" }} />
          <span className="relative inline-flex size-2 rounded-full" style={{ background: tone, boxShadow: `0 0 12px ${tone}` }} />
        </span>
      </div>
      <div className="mt-1.5 text-[14px] font-bold" style={{ color: tone }}>{value}</div>
      <div className="text-[10px] text-[#7C86A3]">{detail}</div>
    </div>
  );
}

function ProgressRing({ pct }: { pct: number }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-12 shrink-0 place-items-center">
      <svg className="size-12 -rotate-90">
        <circle cx="24" cy="24" r={r} fill="none" stroke="#1C2235" strokeWidth="4.5" />
        <circle
          cx="24" cy="24" r={r} fill="none"
          stroke="url(#ringGrad)" strokeWidth="4.5" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (pct / 100) * c}
          style={{ transition: "stroke-dashoffset 0.8s cubic-bezier(0.2,0.8,0.3,1)" }}
        />
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
      </svg>
      <span className="mono absolute text-[10px] font-bold text-[#C9B4FF]">{pct}%</span>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-[var(--line)] bg-[rgba(139,92,246,0.05)] px-1 py-1.5">
      <div className="text-[12.5px] font-bold leading-none">{value}</div>
      <div className="mt-0.5 text-[7.5px] font-semibold uppercase tracking-[0.16em] text-[#5A6378]">{label}</div>
    </div>
  );
}

function RailButton({ icon, label, hint, onClick }: { icon: React.ReactNode; label: string; hint: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12px] font-medium text-[#8B93A7] hover:bg-[rgba(139,92,246,0.09)] hover:text-white"
    >
      <span className="grid size-6 place-items-center rounded-lg border border-[var(--line)] bg-[rgba(139,92,246,0.06)] text-[#A78BFA] group-hover:border-[rgba(139,92,246,0.4)]">{icon}</span>
      {label}
      <span className="ml-auto text-[9px] uppercase tracking-wider text-[#3A4358] group-hover:text-[#7C86A3]">{hint}</span>
    </button>
  );
}
