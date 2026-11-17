// app/api/admin/settings/route.ts
import { NextRequest } from "next/server";
import { requireAdminUser, isErrorResponse } from "@/lib/admin/guard";
import { ok, badRequest } from "@/lib/api/response";
import { getMaintenance, setMaintenance } from "@/lib/site/settings";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const guard = await requireAdminUser(req);
  if (isErrorResponse(guard)) return guard;
  return ok(await getMaintenance());
}

// PATCH { enabled: boolean, message?: string }
export async function PATCH(req: NextRequest) {
  const guard = await requireAdminUser(req);
  if (isErrorResponse(guard)) return guard;
  const body = await req.json().catch(() => null);
  if (!body || typeof body.enabled !== "boolean") return badRequest("enabled (true/false) is required");
  const m = await setMaintenance(body.enabled, typeof body.message === "string" ? body.message : undefined);
  return ok(m, m.enabled ? "Site is now closed to customers" : "Site is now open");
}