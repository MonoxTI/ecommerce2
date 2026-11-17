// app/api/site-status/route.ts — public: is the shop closed?
import { NextResponse } from "next/server";
import { getMaintenance } from "@/lib/site/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  const m = await getMaintenance();
  return NextResponse.json({ maintenance: m.enabled, message: m.message }, { headers: { "Cache-Control": "no-store" } });
}