// Secure Paystack server functions.
// The browser supplies identity + SKU only. Amount and product identity are
// resolved from the canonical ResoCatalog service on the server.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { resolveOptionalSupabaseUser } from "@/lib/optional-auth.server";
import { getCanonicalProduct, priceNgnMinor } from "./catalog-canonical.server";

const PAYSTACK_BASE = "https://api.paystack.co";
const CANONICAL_STORE_ORIGIN = "https://store.resofit.fit";

function getSecret(): string {
  const s = process.env.PAYSTACK_SECRET_KEY;
  if (!s) throw new Error("PAYSTACK_SECRET_KEY not configured");
  return s;
}

const Attribution = z
  .object({
    rsid: z.string().max(128).optional().nullable(),
    utm_source: z.string().max(128).optional().nullable(),
    utm_medium: z.string().max(128).optional().nullable(),
    utm_campaign: z.string().max(128).optional().nullable(),
    utm_content: z.string().max(128).optional().nullable(),
    utm_term: z.string().max(128).optional().nullable(),
    funnel_origin: z.string().max(128).optional().nullable(),
    ref_code: z.string().max(128).optional().nullable(),
    referral_captured_at: z.string().max(128).optional().nullable(),
  })
  .partial()
  .optional()
  .nullable();

export const initiatePaystackPayment = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        email: z.string().email().max(200),
        sku: z.string().min(1).max(64),
        authToken: z.string().min(20).max(4096).nullable().optional(),
        attribution: Attribution,
        variant: z.string().max(64).optional().nullable(),
        quantity: z.number().int().positive().max(99).default(1),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const identity = await resolveOptionalSupabaseUser(data.authToken);
    const product = await getCanonicalProduct(data.sku);
    if (!product) throw new Error("Product not found in canonical catalog");

    const amountKobo = priceNgnMinor(product, data.quantity);
    const reference = `RSFX-${crypto.randomUUID().replaceAll("-", "").slice(0, 24).toUpperCase()}`;

    // Persist the exact server-resolved commercial state before redirecting.
    const { error: insertErr } = await supabaseAdmin.from("orders").insert({
      user_id: identity.userId,
      reference,
      product_id: product.sku,
      product_name: product.name,
      amount_ngn: amountKobo / 100,
      status: "pending",
      customer_email: data.email,
    });
    if (insertErr) throw new Error(`Order persistence failed: ${insertErr.message}`);

    const res = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${getSecret()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: data.email,
        amount: amountKobo,
        reference,
        currency: "NGN",
        callback_url: `${CANONICAL_STORE_ORIGIN}/checkout/callback?reference=${encodeURIComponent(reference)}`,
        metadata: {
          sku: product.sku,
          productName: product.name,
          handle: product.handle ?? null,
          userId: identity.userId,
          variant: data.variant ?? null,
          quantity: data.quantity,
          rsid: data.attribution?.rsid ?? null,
          utm_source: data.attribution?.utm_source ?? null,
          utm_medium: data.attribution?.utm_medium ?? null,
          utm_campaign: data.attribution?.utm_campaign ?? null,
          utm_content: data.attribution?.utm_content ?? null,
          utm_term: data.attribution?.utm_term ?? null,
          funnel_origin: data.attribution?.funnel_origin ?? "resofit",
          ref: data.attribution?.ref_code ?? null,
          referral_captured_at: data.attribution?.referral_captured_at ?? null,
        },
      }),
    });

    const body = (await res.json()) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url: string; reference: string };
    };
    if (!res.ok || !body.status || !body.data) {
      throw new Error(`Paystack init failed: ${body.message ?? res.statusText}`);
    }

    return {
      reference: body.data.reference,
      authorizationUrl: body.data.authorization_url,
      sku: product.sku,
      productName: product.name,
      amountNGN: amountKobo / 100,
      currency: "NGN",
    };
  });

export const verifyPaystackPayment = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ reference: z.string().min(4).max(128) }).parse(d))
  .handler(async ({ data }) => {
    const { data: order, error: orderError } = await supabaseAdmin
      .from("orders")
      .select("reference,amount_ngn,customer_email,product_id,product_name,status,paystack_data")
      .eq("reference", data.reference)
      .maybeSingle();

    if (orderError) throw new Error("Order lookup failed");
    // Never treat a valid Paystack reference as proof that this store created
    // the order. The pending order is the expected commercial state.
    if (!order) return null;

    const paystackData =
      order.paystack_data && typeof order.paystack_data === "object"
        ? (order.paystack_data as Record<string, unknown>)
        : {};
    if (order.status === "paid" && paystackData.webhook_processed === true) {
      return {
        status: "success" as const,
        amountNGN: Number(order.amount_ngn),
        productId: order.product_id,
        productName: order.product_name,
        email: order.customer_email,
      };
    }
    // A provider-side verification is not the order-state authority. Only the
    // signed webhook may set webhook_processed and unlock delivery.
    if (order.status === "paid") return { status: "pending" as const };
    if (!["pending", "failed"].includes(String(order.status))) return { status: "failed" as const };

    const res = await fetch(
      `${PAYSTACK_BASE}/transaction/verify/${encodeURIComponent(data.reference)}`,
      { headers: { Authorization: `Bearer ${getSecret()}` }, cache: "no-store" },
    );
    const body = (await res.json()) as {
      status?: boolean;
      data?: {
        status: string;
        amount: number;
        currency?: string;
        customer?: { email?: string };
      };
    };
    if (!res.ok || !body.status || !body.data) return null;
    if (body.data.status !== "success" || body.data.currency !== "NGN") {
      return { status: "failed" as const };
    }
    if (Number(order.amount_ngn) * 100 !== Number(body.data.amount)) {
      return { status: "failed" as const };
    }

    return {
      status: "pending" as const,
      amountNGN: Number(order.amount_ngn),
      productId: order.product_id,
      productName: order.product_name,
      email: body.data.customer?.email ?? order.customer_email ?? "",
    };
  });
