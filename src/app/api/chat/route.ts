import { runPipeline } from "@/lib/orchestrator";
import type { StreamEvent } from "@/lib/types";
import { rateLimitOrThrow } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function POST(req: Request) {
  const limited = rateLimitOrThrow(req, "chat", 12);
  if (limited) return limited;
  const body = (await req.json().catch(() => null)) as { projectId?: string; message?: string } | null;
  const message = (body?.message ?? "").trim();
  if (!message) {
    return Response.json({ error: "message required" }, { status: 400 });
  }

  const stream = new TransformStream<Uint8Array, Uint8Array>();
  const writer = stream.writable.getWriter();
  const encoder = new TextEncoder();
  const send = async (ev: StreamEvent) => {
    try {
      await writer.write(encoder.encode(JSON.stringify(ev) + "\n"));
    } catch {
      /* client disconnected */
    }
  };

  (async () => {
    try {
      await runPipeline({ message, projectId: body?.projectId, emit: (ev) => void send(ev) });
    } catch (err) {
      await send({ kind: "error", text: err instanceof Error ? err.message : String(err), at: Date.now() });
    } finally {
      try { await writer.close(); } catch { /* noop */ }
    }
  })();

  return new Response(stream.readable, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache",
      "X-Accel-Buffering": "no",
    },
  });
}
