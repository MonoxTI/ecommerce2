// app/api/featured-products/route.ts — the products shown under "Featured Wigs" on the home page
import { NextRequest } from "next/server";
import { handleGetFeaturedProducts } from "@/lib/products/handler";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return handleGetFeaturedProducts(req);
}