// Shared types for ROBLOX AI STUDIO.
// NodeSpec is the canonical instance-tree description consumed by:
//  - the database layer (persisted rows)
//  - the RBXLX serializer (real .rbxlx XML export)
//  - the Studio plugin protocol (queued build operations)

export type Vec3 = [number, number, number];
export type Hex = string; // "RRGGBB"

export interface NodeSpec {
  className: string;
  name: string;
  props?: Record<string, unknown>;
  source?: string; // Luau source for Script/LocalScript/ModuleScript
  children?: NodeSpec[];
}

export interface PlanTask {
  id: string;
  phase: string;
  title: string;
  detail: string;
  status: "pending" | "running" | "done" | "failed";
}

export type Genre = "obby" | "simulator" | "tycoon" | "survival" | "racing" | "rpg" | "custom";
export type Style = "stylized" | "realistic" | "cartoon" | "lowpoly" | "scifi" | "horror";
export type Scale = "small" | "medium" | "large";

export interface IntentSpec {
  genre: Genre;
  style: Style;
  scale: Scale;
  title: string;
  summary: string;
  reason: string;
  // Parsed feature toggles
  wantsPets: boolean;
  wantsTrading: boolean;
  wantsMultiplayer: boolean;
  wantsVehicles: boolean;
  themeWord: string; // e.g. "space", "pirate", "ninja"
  features?: {
    wantsPets: boolean;
    wantsTrading: boolean;
    wantsMultiplayer: boolean;
    wantsVehicles: boolean;
    wantsLoot: boolean;
    wantsMissions: boolean;
    wantsDayNight: boolean;
    wantsCity: boolean;
    wantsBosses: boolean;
  };
}

export interface StreamEvent {
  kind:
    | "phase"
    | "thought"
    | "tool_call"
    | "tool_result"
    | "log"
    | "warn"
    | "done"
    | "error";
  phase?: string;
  text?: string;
  tool?: string;
  args?: Record<string, unknown>;
  result?: Record<string, unknown>;
  ok?: boolean;
  at?: number;
}

export interface SnapshotNode {
  id: string;
  parentId: string | null;
  className: string;
  name: string;
  props: Record<string, unknown>;
  hasSource: boolean;
  ord: number;
  children: SnapshotNode[];
}

export interface ProjectSnapshot {
  project: {
    id: string;
    name: string;
    idea: string;
    genre: string;
    style: string;
    scale: string;
    status: string;
    connectionKey: string;
    plan: PlanTask[];
    report: unknown;
    createdAt: string;
  };
  roots: SnapshotNode[];
  scripts: { id: string; name: string; className: string; path: string; lines: number }[];
  tests: { id: string; kind: string; status: string; summary: unknown; createdAt: string }[];
  assets: {
    id: string;
    query: string;
    assetId: string | null;
    name: string;
    assetType: string;
    creator: string;
    verified: boolean;
    used: boolean;
  }[];
  ops: {
    id: number;
    phase: string;
    tool: string;
    status: string;
    createdAt: string;
  }[];
  studio: {
    status: string;
    pluginVersion: string | null;
    placeName: string | null;
    lastHeartbeat: string | null;
    output: { type: string; text: string; at: string }[];
    acked: number;
    ackErrors: number;
    queued: number;
  };
  messages: { role: string; content: string; createdAt: string }[];
  counts: {
    nodes: number;
    scripts: number;
    parts: number;
    gui: number;
    queuedForStudio: number;
  };
}
