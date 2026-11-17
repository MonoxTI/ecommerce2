// app/api/orders/route.ts

import { NextRequest, NextResponse } from "next/server";
import { handleGetMyOrders, handleCheckout } from "@/lib/orders/handlers";
import { getMaintenance } from "@/lib/site/settings";

// GET  /api/orders  → paginated order history for logged-in user
// POST /api/orders  → checkout: create order from cart
//                    Body: { addressId, couponCode?, notes? }

export async function GET(req: NextRequest) {
  return handleGetMyOrders(req);
}

export async function POST(req: NextRequest) {
  // Site closed for maintenance: no new orders
  const maint = await getMaintenance();
  if (maint.enabled) {
    return NextResponse.json({ error: maint.message }, { status: 503 });
  }
  return handleCheckout(req);
}