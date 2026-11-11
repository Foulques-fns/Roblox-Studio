import { listProjects } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await listProjects();
  return Response.json({
    projects: rows.map((p) => ({
      id: p.id,
      name: p.name,
      genre: p.genre,
      style: p.style,
      status: p.status,
      createdAt: p.createdAt,
    })),
  });
}
