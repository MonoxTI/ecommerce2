// app/api/payments/yoco/route.ts
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/DB/prisma";
import { getCurrentUser } from "@/lib/auth/JWT";
import { ok, badRequest, unauthorized, notFound } from "@/lib/api/response";
import { createYocoCheckout } from "@/lib/payments/yoco";
import { getMaintenance } from "@/lib/site/settings";

export async function POST(req: NextRequest) {
  // Site closed for maintenance: no new payments
  const maint = await getMaintenance();
  if (maint.enabled) return NextResponse.json({ error: maint.message }, { status: 503 });

  const user = await getCurrentUser(req);
  if (!user) return unauthorized();

  const body = await req.json().catch(() => null);
  if (!body?.orderId) return badRequest("orderId is required");

  const order = await db.order.findFirst({
    where:   { id: body.orderId, userId: user.sub },
    include: { payment: true, user: { select: { name: true, email: true } } },
  });

  if (!order)                              return notFound("Order not found");
  if (order.payment?.status === "SUCCESS") return badRequest("Order already paid");
  if (order.status === "CANCELLED")        return badRequest("Order has been cancelled");

  const appUrl     = process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const successUrl = `${appUrl}/checkout/success?orderId=${order.id}`;
  const cancelUrl  = `${appUrl}/checkout/cancelled?orderId=${order.id}`;

  // Check Yoco is configured
  if (!process.env.YOCO_SECRET_KEY) {
    return badRequest("Yoco is not configured. Add YOCO_SECRET_KEY to your environment variables.");
  }

  let checkoutId: string;
  let redirectUrl: string;

  try {
    const result = await createYocoCheckout({
      orderId:     order.id,
      orderNumber: order.id.slice(0, 8).toUpperCase(), // same number customers see (#00E363FD)
      amountCents: Number(order.total),
      successUrl,
      cancelUrl,
    });
    checkoutId  = result.id;
    redirectUrl = result.redirectUrl;
  } catch (err: any) {
    console.error("[Yoco] Checkout creation failed:", err.message);
    return badRequest(err.message ?? "Failed to create Yoco checkout session");
  }

  // Store pending payment
  await db.payment.upsert({
    where:  { orderId: order.id },
    update: { transactionId: checkoutId, provider: "yoco" },
    create: {
      orderId:       order.id,
      provider:      "yoco",
      transactionId: checkoutId,
      status:        "PENDING",
      amount:        order.total,
    },
  });

  return ok({ redirectUrl, checkoutId });
}