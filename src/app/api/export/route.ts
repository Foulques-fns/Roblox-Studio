import { projectForest } from "@/lib/mcp";
import { serializeProject, verifyRbxlx } from "@/lib/rbxlx";
import { getProject, logOp } from "@/lib/store";
import { readFile } from "fs/promises";
import { join } from "path";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind") ?? "rbxlx";
  const projectId = url.searchParams.get("projectId") ?? "";

  if (kind === "obj") {
    const file = (url.searchParams.get("file") ?? "").replace(/[^\w.-]/g, "");
    try {
      const obj = await readFile(join(process.env.TMPDIR ?? "/tmp", "ai-studio-meshes", projectId, file), "utf8");
      return new Response(obj, {
        headers: { "Content-Type": "text/plain", "Content-Disposition": `attachment; filename="${file}"` },
      });
    } catch {
      return Response.json({ error: "mesh not found — generate one via mesh.generate" }, { status: 404 });
    }
  }

  if (!projectId) return Response.json({ error: "projectId required" }, { status: 400 });
  const project = await getProject(projectId);
  if (!project) return Response.json({ error: "project not found" }, { status: 404 });

  const forest = await projectForest(projectId);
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
  if (!check.ok) {
    await logOp(projectId, "Export", "project.export_rbxlx", {}, "error", { errors: check.errors });
    return Response.json({ error: "verification failed", errors: check.errors }, { status: 500 });
  }
  const safeName = project.name.replace(/[^\w -]/g, "").replace(/\s+/g, "_") || "game";
  return new Response(serialized.xml, {
    headers: {
      "Content-Type": "application/xml",
      "Content-Disposition": `attachment; filename="${safeName}.rbxlx"`,
      "X-AIS-Items": String(serialized.stats.items),
      "X-AIS-Bytes": String(serialized.stats.bytes),
    },
  });
}
