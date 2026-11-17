// lib/site/settings.ts
// Site-wide switches stored in the database (table "SiteSetting").
import { db } from "@/lib/DB/prisma";

export type Maintenance = { enabled: boolean; message: string };

export const DEFAULT_MESSAGE =
  "We're under construction. We'll be back soon — thank you for your patience.";

const KEY = "maintenance";
let cache: { at: number; value: Maintenance } | null = null;

/** Never throws: if the database can't be read the site stays OPEN. */
export async function getMaintenance(): Promise<Maintenance> {
  if (cache && Date.now() - cache.at < 5000) return cache.value;
  let value: Maintenance = { enabled: false, message: DEFAULT_MESSAGE };
  try {
    const row = await (db as any).siteSetting.findUnique({ where: { key: KEY } });
    if (row?.value) {
      const p = JSON.parse(row.value);
      value = { enabled: !!p.enabled, message: String(p.message || DEFAULT_MESSAGE) };
    }
  } catch (err) {
    console.error("[Settings] Could not read maintenance mode:", err);
  }
  cache = { at: Date.now(), value };
  return value;
}

export async function setMaintenance(enabled: boolean, message?: string): Promise<Maintenance> {
  const value: Maintenance = { enabled, message: (message ?? "").trim().slice(0, 300) || DEFAULT_MESSAGE };
  await (db as any).siteSetting.upsert({
    where:  { key: KEY },
    update: { value: JSON.stringify(value) },
    create: { key: KEY, value: JSON.stringify(value) },
  });
  cache = { at: Date.now(), value };
  return value;
}