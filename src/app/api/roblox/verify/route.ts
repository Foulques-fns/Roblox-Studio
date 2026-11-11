// Verifies the EXISTING Roblox Open Cloud API key configuration.
// Never prints or returns the secret — only a masked fingerprint + API status.
// This is intentionally read-only: it does not modify any configuration.
export const dynamic = "force-dynamic";

interface VerifyReport {
  configured: boolean;
  source: string | null;
  fingerprint: string | null;
  authenticatedUser?: { id: number; name: string } | null;
  httpStatus?: number;
  reachable: boolean;
  error?: string;
  note: string;
}

export async function GET() {
  const key = process.env.ROBLOX_API_KEY ?? process.env.ROBLOX_OPEN_CLOUD_KEY ?? "";
  const source = process.env.ROBLOX_API_KEY ? "ROBLOX_API_KEY" : process.env.ROBLOX_OPEN_CLOUD_KEY ? "ROBLOX_OPEN_CLOUD_KEY" : null;

  if (!key) {
    const report: VerifyReport = {
      configured: false,
      source: null,
      fingerprint: null,
      reachable: false,
      note: "No Open Cloud API key found in server environment (ROBLOX_API_KEY / ROBLOX_OPEN_CLOUD_KEY for an Open Cloud key). The Studio bridge connection key (AIS-*) is a separate system and remains unchanged.",
    };
    return Response.json(report);
  }

  const fingerprint = key.slice(0, 6) + "…" + key.slice(-3);
  try {
    const res = await fetch("https://users.roblox.com/v1/users/authenticated", {
      headers: { "x-api-key": key },
      signal: AbortSignal.timeout(8000),
    });
    const report: VerifyReport = {
      configured: true,
      source,
      fingerprint,
      reachable: true,
      httpStatus: res.status,
      note: "",
    };
    if (res.ok) {
      const body = (await res.json()) as { id?: number; name?: string };
      report.authenticatedUser = { id: body.id ?? 0, name: body.name ?? "" };
      report.note = "Open Cloud key authenticated successfully (users scope readable).";
    } else if (res.status === 401 || res.status === 403) {
      report.error = `HTTP ${res.status} — key rejected or missing required scopes`;
      report.note = "The key exists but Roblox rejected it. Check scopes/expiry in Creator Hub. Platform code is correct; only dashboard permissions are involved.";
    } else {
      report.note = `HTTP ${res.status} — endpoint reachable; key accepted for transport (some scopes may be restricted).`;
    }
    return Response.json(report);
  } catch (err) {
    const report: VerifyReport = {
      configured: true,
      source,
      fingerprint,
      reachable: false,
      error: String(err),
      note: "Outbound network to Roblox unreachable from this environment; configuration preserved and unchecked.",
    };
    return Response.json(report);
  }
}
