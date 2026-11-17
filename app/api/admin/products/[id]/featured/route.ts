// app/api/admin/products/[id]/featured/route.ts
import { NextRequest } from "next/server";
import { handleSetFeatured } from "@/lib/products/handler";

// POST /api/admin/products/[id]/featured   body: { featured: boolean }
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleSetFeatured(req, id);
}