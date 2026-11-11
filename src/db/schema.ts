import {
  pgTable,
  text,
  jsonb,
  timestamp,
  integer,
  boolean,
  bigserial,
} from "drizzle-orm/pg-core";

export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  idea: text("idea").notNull().default(""),
  genre: text("genre").notNull().default("obby"),
  style: text("style").notNull().default("stylized"),
  scale: text("scale").notNull().default("medium"),
  status: text("status").notNull().default("draft"),
  connectionKey: text("connection_key").notNull(),
  plan: jsonb("plan").notNull().default([]),
  report: jsonb("report"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const nodes = pgTable("nodes", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  parentId: text("parent_id"),
  className: text("class_name").notNull(),
  name: text("name").notNull(),
  props: jsonb("props").notNull().default({}),
  source: text("source"),
  ord: integer("ord").notNull().default(0),
  managed: boolean("managed").notNull().default(true),
});

export const ops = pgTable("ops", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  projectId: text("project_id").notNull(),
  phase: text("phase").notNull().default(""),
  tool: text("tool").notNull(),
  args: jsonb("args").notNull().default({}),
  status: text("status").notNull().default("ok"),
  result: jsonb("result"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const studioOps = pgTable("studio_ops", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  seq: bigserial("seq", { mode: "number" }).notNull(),
  payload: jsonb("payload").notNull(),
  status: text("status").notNull().default("pending"), // pending|running|done|error
  result: jsonb("result"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const studioSessions = pgTable("studio_sessions", {
  projectId: text("project_id").primaryKey(),
  status: text("status").notNull().default("disconnected"),
  pluginVersion: text("plugin_version"),
  placeName: text("place_name"),
  lastHeartbeat: timestamp("last_heartbeat"),
  output: jsonb("output").notNull().default([]),
  hierarchy: jsonb("hierarchy"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const testRuns = pgTable("test_runs", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  kind: text("kind").notNull().default("static"),
  status: text("status").notNull().default("passed"),
  summary: jsonb("summary").notNull().default({}),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const assets = pgTable("assets", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  query: text("query").notNull().default(""),
  provider: text("provider").notNull().default("roblox"),
  assetId: text("asset_id"),
  name: text("name").notNull().default(""),
  assetType: text("asset_type").notNull().default("Model"),
  creator: text("creator").notNull().default(""),
  verified: boolean("verified").notNull().default(false),
  used: boolean("used").notNull().default(false),
  meta: jsonb("meta").notNull().default({}),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const messages = pgTable("messages", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  role: text("role").notNull().default("user"),
  content: text("content").notNull().default(""),
  events: jsonb("events").notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
