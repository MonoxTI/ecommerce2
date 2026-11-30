// app/api/admin/availability/[id]/route.ts
import { NextRequest } from "next/server";
import { db } from "@/lib/DB/prisma";
import { requireAdminUser, isErrorResponse } from "@/lib/admin/guard";
import { ok, badRequest, notFound } from "@/lib/api/response";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminUser(req);
  if (isErrorResponse(guard)) return guard;
  const { id } = await params;
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return badRequest("Invalid body");

  const data: Record<string, any> = {};
  if ("active" in b) data.active = !!b.active;
  if ("startTime" in b) { if (!TIME.test(b.startTime)) return badRequest("Invalid start time"); data.startTime = b.startTime; }
  if ("endTime" in b)   { if (!TIME.test(b.endTime))   return badRequest("Invalid end time");   data.endTime = b.endTime; }
  if ("dayOfWeek" in b) {
    if (b.dayOfWeek !== null && !(Number.isInteger(b.dayOfWeek) && b.dayOfWeek >= 0 && b.dayOfWeek <= 6)) return badRequest("Invalid day");
    data.dayOfWeek = b.dayOfWeek;
  }
  if ("specificDate" in b) {
    if (b.specificDate !== null && !DATE.test(b.specificDate)) return badRequest("Invalid date");
    data.specificDate = b.specificDate;
  }
  if (data.startTime && data.endTime && data.endTime <= data.startTime) return badRequest("End time must be after start time");
  if (Object.keys(data).length === 0) return badRequest("Nothing to update");

  try {
    const slot = await (db as any).availability.update({ where: { id }, data });
    return ok(slot, "Availability updated");
  } catch {
    return notFound("Availability not found");
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminUser(req);
  if (isErrorResponse(guard)) return guard;
  const { id } = await params;
  try {
    await (db as any).availability.delete({ where: { id } });
    return ok({ id }, "Availability removed");
  } catch {
    return notFound("Availability not found");
  }
}