import { buildPluginSource } from "@/lib/plugin";
import { getProject } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const projectId = url.searchParams.get("projectId") ?? "";
  const keyParam = url.searchParams.get("key") ?? "";
  let key = keyParam;
  if (!key && projectId) {
    const p = await getProject(projectId);
    key = p?.connectionKey ?? "";
  }
  if (!key) return Response.json({ error: "projectId or key required" }, { status: 400 });
  const base = url.origin;
  const source = buildPluginSource(key, base);
  return new Response(source, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": 'attachment; filename="AIStudioConnector.lua"',
    },
  });
}
