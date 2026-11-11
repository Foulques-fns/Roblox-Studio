"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUp, CarFront, CheckCircle2, ChevronRight, CircleDashed, Factory,
  Flag, Loader2, Mountain, MousePointerClick, PanelRightClose, Skull, Sparkles, Swords,
  Wrench, XCircle,
} from "lucide-react";

export interface ChatItem {
  id: number;
  kind: "user" | "thought" | "phase" | "tool" | "error";
  text?: string;
  tool?: string;
  args?: Record<string, unknown>;
  result?: Record<string, unknown>;
  ok?: boolean;
  pending?: boolean;
  phase?: string;
}

const QUICK = [
  { icon: Mountain, label: "Neon Obby", text: "Build a neon sci-fi obby with 16 stages and checkpoint saving" },
  { icon: MousePointerClick, label: "Pet Simulator", text: "Create a cartoon pet simulator with zones, rebirths and a coin shop" },
  { icon: Skull, label: "Zombie Survival", text: "Make a zombie survival game with waves, swords and revive purchases" },
  { icon: Factory, label: "Tycoon", text: "Build a tycoon with claimable bases, droppers, upgrades and VIP" },
  { icon: CarFront, label: "Kart Racing", text: "Create a kart racing circuit with timed laps, checkpoints and best times" },
  { icon: Swords, label: "Village RPG", text: "Make a medieval RPG with a village, quests, slimes and a gear shop" },
];

export default function ChatPanel({ items, streaming, onSend, hasProject, projectName, panelOpen, onTogglePanel }: {
  items: ChatItem[];
  streaming: boolean;
  onSend: (message: string) => void;
  hasProject: boolean;
  projectName?: string;
  panelOpen?: boolean;
  onTogglePanel?: () => void;
}) {
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [items, streaming]);

  const submit = () => {
    if (!input.trim() || streaming) return;
    onSend(input.trim());
    setInput("");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* console header */}
      <div className="flex items-center justify-between border-b border-[var(--line)] bg-[rgba(7,9,15,0.5)] px-6 py-3.5 backdrop-blur">
        <div className="flex items-center gap-3">
          <span className="grid size-7 place-items-center rounded-lg border border-[var(--line)] bg-[rgba(139,92,246,0.1)]">
            <Sparkles className="size-3.5 text-[#A78BFA]" />
          </span>
          <div>
            <div className="text-[13px] font-bold tracking-wide">{projectName ?? "Studio Console"}</div>
            <div className="text-[9.5px] text-[#5A6378]">orchestration timeline · every event is a real operation</div>
          </div>
          {hasProject && (
            <span className="ml-2 rounded-full border border-[rgba(139,92,246,0.35)] bg-[rgba(139,92,246,0.1)] px-2.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#C9B4FF]">
              project linked
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#5A6378]">
          <span className="hidden sm:inline">MCP · 12-stage</span>
          {streaming ? (
            <span className="flex items-center gap-1.5 text-[#A78BFA]"><span className="pulse-dot size-1.5 rounded-full bg-[#8B5CF6]" /> live</span>
          ) : (
            <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-[#2A3245]" /> idle</span>
          )}
          {onTogglePanel && (
            <button
              onClick={onTogglePanel}
              title={panelOpen ? "Hide inspector — full-width chat" : "Show inspector"}
              className="ml-1 grid size-7 place-items-center rounded-lg border border-[var(--line)] text-[#7C86A3] hover:border-[rgba(139,92,246,0.45)] hover:text-white"
            >
              <PanelRightClose className={`size-3.5 transition ${panelOpen ? "" : "rotate-180"}`} />
            </button>
          )}
        </div>
      </div>

      {/* timeline */}
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-7 py-6 md:px-10">
        {items.length === 0 && (
          <div className="mx-auto max-w-[640px] pb-8 pt-10 text-center">
            <div className="slide-up mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-[var(--line-strong)] bg-[rgba(139,92,246,0.07)] px-4 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.24em] text-[#A78BFA]">
              <span className="pulse-dot size-1.5 rounded-full bg-[#8B5CF6]" /> Autonomous Studio Pipeline
            </div>
            <h1 className="display slide-up text-[clamp(1.9rem,4vw,3rem)] font-bold leading-[1.06]" style={{ animationDelay: "60ms" }}>
              Describe a game.<br />
              <span className="gtext">I ship the whole thing.</span>
            </h1>
            <p className="slide-up mx-auto mt-4 max-w-[520px] text-[12.5px] leading-relaxed text-[#8B93A7]" style={{ animationDelay: "120ms" }}>
              World geometry, production Luau, UI, server-side monetization, a real QA battery — then a verified
              <span className="mono text-[#C9B4FF]"> .rbxlx </span> or a live stream straight into your open Roblox Studio place.
            </p>
            <div className="slide-up mt-8 grid grid-cols-2 gap-2.5 sm:grid-cols-3" style={{ animationDelay: "180ms" }}>
              {QUICK.map((q) => (
                <button
                  key={q.label}
                  onClick={() => onSend(q.text)}
                  className="gcard group flex flex-col items-start gap-2.5 p-3.5 text-left hover:-translate-y-0.5"
                >
                  <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-[rgba(139,92,246,0.25)] to-[rgba(34,211,238,0.12)] text-[#A78BFA] transition group-hover:from-[rgba(139,92,246,0.5)] group-hover:text-white">
                    <q.icon className="size-4" strokeWidth={2} />
                  </span>
                  <span className="text-[11px] font-bold text-[#DDE3F2]">{q.label}</span>
                  <span className="text-[9.5px] leading-snug text-[#5A6378] group-hover:text-[#8B93A7]">{q.text.replace(/^(Build|Create|Make) a /i, "").slice(0, 52)}…</span>
                </button>
              ))}
            </div>
            <div className="slide-up mt-7 flex items-center justify-center gap-5 text-[9.5px] font-semibold uppercase tracking-[0.18em] text-[#3A4358]" style={{ animationDelay: "240ms" }}>
              <span>Luau</span><span>·</span><span>3D worlds</span><span>·</span><span>Monetization</span><span>·</span><span>QA</span><span>·</span><span>Export</span>
            </div>
          </div>
        )}

        {items.map((item) => {
          if (item.kind === "user") {
            return (
              <div key={item.id} className="slide-up flex justify-end">
                <div className="relative max-w-[72%] rounded-2xl rounded-br-sm bg-gradient-to-br from-[#8B5CF6] to-[#6D4AFF] px-4 py-2.5 text-[13px] font-medium text-white shadow-[0_10px_30px_rgba(124,88,247,0.3)]">
                  {item.text}
                </div>
              </div>
            );
          }
          if (item.kind === "phase") {
            return (
              <div key={item.id} className="slide-up flex items-center gap-3 pb-1 pt-5">
                <span className="grid size-6 shrink-0 place-items-center rounded-lg border border-[rgba(34,211,238,0.4)] bg-[rgba(34,211,238,0.1)]">
                  <Flag className="size-3 text-[#22D3EE]" />
                </span>
                <div className="display text-[10.5px] font-bold uppercase tracking-[0.2em] text-[#7CD3EA]">{item.text}</div>
                <div className="h-px flex-1 bg-gradient-to-r from-[rgba(34,211,238,0.4)] via-[rgba(34,211,238,0.12)] to-transparent" />
              </div>
            );
          }
          if (item.kind === "thought") {
            return (
              <div key={item.id} className="slide-up max-w-[84%]">
                <div className="gcard rounded-2xl rounded-tl-sm px-4 py-3 text-[13px] leading-relaxed text-[#C6CDDE]">
                  <MarkdownLite text={item.text ?? ""} />
                </div>
              </div>
            );
          }
          if (item.kind === "tool") return <ToolCard key={item.id} item={item} />;
          if (item.kind === "error") {
            return (
              <div key={item.id} className="slide-up flex items-center gap-2.5 rounded-xl border border-[rgba(255,107,107,0.4)] bg-[rgba(255,107,107,0.07)] px-4 py-3 text-[12px] text-[#FFB3B3]">
                <XCircle className="size-4 shrink-0" /> {item.text}
              </div>
            );
          }
          return null;
        })}

        {streaming && (
          <div className="flex items-center gap-3 pl-1 pt-1">
            <span className="tdots"><span /><span /><span /></span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#5A6378]">orchestrating</span>
          </div>
        )}
        <div className="h-2" />
      </div>

      {/* composer */}
      <div className="border-t border-[var(--line)] bg-[rgba(7,9,15,0.55)] p-4 backdrop-blur">
        <div className="gcard flex items-end gap-2 p-2 transition-shadow focus-within:shadow-[0_0_0_3px_rgba(139,92,246,0.14)]" style={{ borderRadius: 16 }}>
          <div className="flex-1">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
              placeholder={hasProject ? "Iterate — 'add 4 stages' · 'sync to studio' · 'set product Coins500 123456789' · 'export'…" : "Describe the Roblox game you want shipped…"}
              rows={2}
              className="w-full resize-none bg-transparent px-2.5 py-2 text-[13px] leading-relaxed outline-none placeholder:text-[#49516B]"
            />
          </div>
          <button
            onClick={submit}
            disabled={streaming || !input.trim()}
            className="cta-glow grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#22D3EE] text-[#080A12] enabled:hover:brightness-110 disabled:opacity-30"
          >
            {streaming ? <Loader2 className="size-4.5 spin-slow" /> : <ArrowUp className="size-4.5" strokeWidth={2.6} />}
          </button>
        </div>
        <div className="mt-2 flex items-center gap-2 px-1.5 text-[9.5px] uppercase tracking-[0.16em] text-[#49516B]">
          <CircleDashed className="size-3" /> enter sends · shift+enter new line · ops audited
        </div>
      </div>
    </div>
  );
}

function ToolCard({ item }: { item: ChatItem }) {
  const [open, setOpen] = useState(false);
  const done = !item.pending;
  const ok = item.ok !== false;
  return (
    <div
      className="slide-up rounded-xl border text-[12px]"
      style={{
        borderColor: done && ok ? "rgba(74,222,128,0.25)" : done ? "rgba(255,107,107,0.35)" : "rgba(139,92,246,0.4)",
        background: done && ok ? "rgba(74,222,128,0.035)" : done ? "rgba(255,107,107,0.05)" : "rgba(139,92,246,0.07)",
      }}
    >
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left">
        <span
          className="grid size-6 shrink-0 place-items-center rounded-md"
          style={{ background: done && ok ? "rgba(74,222,128,0.12)" : done ? "rgba(255,107,107,0.12)" : "rgba(139,92,246,0.14)" }}
        >
          <Wrench className="size-3" strokeWidth={2.4} style={{ color: done && ok ? "#4ADE80" : done ? "#FF6B6B" : "#A78BFA" } as never} />
        </span>
        <span className="mono text-[12px] font-semibold text-[#E4E9F6]">{item.tool}</span>
        <span className="truncate text-[11px] text-[#5A6378]">{summarizeArgs(item.args)}</span>
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          {item.pending
            ? <Loader2 className="size-3.5 spin-slow text-[#A78BFA]" />
            : ok
              ? <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-[#4ADE80]"><CheckCircle2 className="size-3.5" /> ok</span>
              : <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-[#FF6B6B]"><XCircle className="size-3.5" /> fail</span>}
          <ChevronRight className={`size-3 text-[#3A4358] transition-transform ${open ? "rotate-90" : ""}`} />
        </span>
      </button>
      {open && (
        <div className="border-t border-[rgba(148,163,250,0.1)] px-3.5 py-2.5">
          <pre className="mono max-h-60 overflow-auto rounded-lg bg-[#07090F] p-3 text-[10.5px] leading-relaxed text-[#8B93A7]">
            {JSON.stringify({ args: item.args, result: item.result }, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

function summarizeArgs(args?: Record<string, unknown>): string {
  if (!args || Object.keys(args).length === 0) return "";
  return Object.entries(args).map(([k, v]) => `${k}=${typeof v === "object" ? "…" : String(v).slice(0, 26)}`).join(" ");
}

function MarkdownLite({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return (
    <span>
      {parts.map((p, i) => {
        if (p.startsWith("**") && p.endsWith("**")) return <strong key={i} className="font-semibold text-[#EAF7FF]">{p.slice(2, -2)}</strong>;
        if (p.startsWith("*") && p.endsWith("*") && p.length > 2) return <em key={i}>{p.slice(1, -1)}</em>;
        if (p.startsWith("`") && p.endsWith("`")) return <code key={i} className="mono rounded-md bg-[rgba(139,92,246,0.16)] px-1.5 py-0.5 text-[11px] text-[#C9B4FF]">{p.slice(1, -1)}</code>;
        return <span key={i}>{p}</span>;
      })}
    </span>
  );
}
