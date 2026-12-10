import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getCanonicalProduct, priceNgnMinor } from "@/lib/catalog-canonical.server";
import { resolveOptionalSupabaseUser } from "@/lib/optional-auth.server";

const PAYSTACK_BASE = "https://api.paystack.co";
const CANONICAL_STORE_ORIGIN = "https://store.resofit.fit";
const Input = z.object({
  email: z.string().email().max(200),
  sku: z.string().min(1).max(64),
  quantity: z.number().int().positive().max(99).default(1),
  attribution: z.record(z.string().max(128)).optional(),
});

export const Route = createFileRoute("/api/checkout/initiate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const data = Input.parse(await request.json());
          const authorization = request.headers.get("authorization");
          if (authorization && (!authorization.startsWith("Bearer ") || !authorization.slice(7).trim())) {
            return Response.json({ error: "Unauthorized" }, { status: 401 });
          }
          let identity: Awaited<ReturnType<typeof resolveOptionalSupabaseUser>>;
          try {
            identity = await resolveOptionalSupabaseUser(authorization?.slice(7) ?? null);
          } catch {
            return Response.json({ error: "Unauthorized" }, { status: 401 });
          }
          if (!process.env.PAYSTACK_SECRET_KEY) throw new Error("PAYSTACK_SECRET_KEY not configured");

          const product = await getCanonicalProduct(data.sku);
          if (!product) return Response.json({ error: "Product not found" }, { status: 404 });
          const amountKobo = priceNgnMinor(product, data.quantity);
          const reference = `RSFX-${crypto.randomUUID().replaceAll("-", "").slice(0, 24).toUpperCase()}`;

          const { error } = await supabaseAdmin.from("orders").insert({
            user_id: identity.userId,
            reference,
            product_id: product.sku,
            product_name: product.name,
            amount_ngn: amountKobo / 100,
            status: "pending",
            customer_email: data.email,
          });
          if (error) throw new Error(`Order persistence failed: ${error.message}`);

          const paystack = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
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
                ...data.attribution,
                ref: data.attribution?.ref_code ?? data.attribution?.ref ?? null,
                referral_captured_at: data.attribution?.referral_captured_at ?? null,
                userId: identity.userId,
                quantity: data.quantity,
              },
            }),
          });
          const body = await paystack.json();
          if (!paystack.ok || !body.status || !body.data?.authorization_url) {
            throw new Error(body.message || "Paystack initialization failed");
          }

          return Response.json({
            reference: body.data.reference,
            authorizationUrl: body.data.authorization_url,
            sku: product.sku,
            productName: product.name,
            amountNGN: amountKobo / 100,
            currency: "NGN",
          });
        } catch (error) {
          return Response.json({ error: error instanceof Error ? error.message : "Checkout initialization failed" }, { status: 400 });
        }
      },
    },
  },
});
