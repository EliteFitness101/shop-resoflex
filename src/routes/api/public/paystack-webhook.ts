import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";
import { buildSignedAssetUrl } from "@/lib/asset-signing.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Never hard-code Make webhook URLs: this repository is public and the URL is a bearer-like endpoint secret.
const MAKE_WEBHOOK_URL = process.env.MAKE_PAYSTACK_WEBHOOK_URL;

async function forwardToMake(event: string, payload: Record<string, unknown>) {
  if (!MAKE_WEBHOOK_URL) {
    console.info("[paystack-webhook] Make forwarding skipped: MAKE_PAYSTACK_WEBHOOK_URL is not configured.");
    return;
  }

  let target: URL;
  try {
    target = new URL(MAKE_WEBHOOK_URL);
  } catch {
    console.error("[paystack-webhook] Make forwarding skipped: configured URL is invalid.");
    return;
  }
  if (target.protocol !== "https:" || !target.hostname.endsWith(".make.com")) {
    console.error("[paystack-webhook] Make forwarding skipped: configured URL must be an HTTPS Make webhook.");
    return;
  }

  // Whitelist only attribution and transaction fields. Never forward customer email or raw Paystack data.
  const safePayload = Object.fromEntries(
    Object.entries({
      reference: payload.reference,
      amountNGN: payload.amountNGN,
      currency: payload.currency ?? "NGN",
      productId: payload.productId,
      sku: payload.sku,
      quantity: payload.quantity,
      rsid: payload.rsid,
      utm_source: payload.utm_source,
      utm_medium: payload.utm_medium,
      utm_campaign: payload.utm_campaign,
      utm_content: payload.utm_content,
      funnel_origin: payload.funnel_origin,
    }).filter(([, value]) => value !== undefined && value !== null),
  );

  try {
    const response = await fetch(target.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, ts: new Date().toISOString(), source: "paystack_webhook", ...safePayload }),
    });
    if (!response.ok) {
      console.error("[paystack-webhook] Make forward returned HTTP", response.status);
    }
  } catch (e) {
    console.error("[paystack-webhook] Make forward failed:", e);
  }
}

// Real Paystack webhook. Verifies Paystack-Signature with the webhook signing secret
// or legacy X-Paystack-Signature with PAYSTACK_SECRET_KEY before processing the raw body.
// Configure: Paystack dashboard → Settings → API & Webhooks → URL:
//   https://store.resofit.fit/api/public/paystack-webhook
export const Route = createFileRoute("/api/public/paystack-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const modernSignature = request.headers.get("paystack-signature");
        const legacySignature = request.headers.get("x-paystack-signature");
        const modernSecret = process.env.PAYSTACK_WEBHOOK_SIGNING_SECRET;
        const legacySecret = process.env.PAYSTACK_SECRET_KEY;
        if (!modernSignature && !legacySignature) return new Response("Missing signature", { status: 401 });
        if (modernSignature && !modernSecret && !legacySignature) {
          console.error("[paystack-webhook] Paystack-Signature present but PAYSTACK_WEBHOOK_SIGNING_SECRET is not configured");
          return new Response("Webhook signing secret not configured", { status: 500 });
        }
        if (!modernSecret && !legacySecret) {
          console.error("[paystack-webhook] no Paystack webhook verification secret is configured");
          return new Response("Webhook signing secret not configured", { status: 500 });
        }

        const rawBody = Buffer.from(await request.arrayBuffer());
        let valid = false;

        if (modernSignature && modernSecret) {
          const parts = modernSignature.split(",").map((part) => part.trim());
          const timestampPart = parts.find((part) => part.startsWith("t="))?.slice(2) ?? "";
          const timestamp = Number(timestampPart);
          const nowSeconds = Math.floor(Date.now() / 1000);
          const signatureValues = parts
            .filter((part) => part.startsWith("v1="))
            .map((part) => {
              const value = part.slice(3);
              const separator = value.indexOf(":");
              return separator >= 0 ? value.slice(separator + 1) : "";
            })
            .filter((value) => /^[a-f0-9]{128}$/i.test(value));

          if (
            Number.isSafeInteger(timestamp) &&
            Math.abs(nowSeconds - timestamp) <= 300 &&
            signatureValues.length > 0
          ) {
            const expected = createHmac("sha512", modernSecret)
              .update(timestampPart + ".")
              .update(rawBody)
              .digest();
            valid = signatureValues.some((value) => {
              const received = Buffer.from(value, "hex");
              return received.length === expected.length && timingSafeEqual(expected, received);
            });
          }
        }

        // While Paystack still sends the legacy header, accept it as a safe
        // migration fallback if the modern signing secret is not yet present
        // or if the modern signature does not validate.
        if (!valid && legacySignature && legacySecret) {
          const expected = createHmac("sha512", legacySecret).update(rawBody).digest();
          const received = Buffer.from(legacySignature, "hex");
          valid =
            /^[a-f0-9]{128}$/i.test(legacySignature) &&
            received.length === expected.length &&
            timingSafeEqual(expected, received);
        }

        if (!valid) {
          console.warn("[paystack-webhook] Invalid signature");
          return new Response("Invalid signature", { status: 401 });
        }
        const rawBodyText = rawBody.toString("utf8");

        let event: {
          event: string;
          data?: {
            reference?: string;
            amount?: number;
            currency?: string;
            fees?: number;
            paid_at?: string;
            paidAt?: string;
            gateway_response?: string;
            customer?: { email?: string };
            metadata?: Record<string, unknown>;
          };
        };
        try {
          event = JSON.parse(rawBodyText);
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }

        switch (event.event) {
          case "charge.success": {
            const ref = event.data?.reference ?? "";
            const amountMinor = Number(event.data?.amount ?? 0);
            const amountNGN = amountMinor / 100;
            const email = event.data?.customer?.email;
            if (!ref || !Number.isSafeInteger(amountMinor) || amountMinor <= 0 || event.data?.currency !== "NGN") {
              return new Response("Invalid payment payload", { status: 400 });
            }

            const { data: existingOrder, error: lookupError } = await supabaseAdmin
              .from("orders")
              .select("id,user_id,product_id,product_name,amount_ngn,status,customer_email,paystack_data")
              .eq("reference", ref)
              .maybeSingle();
            if (lookupError) {
              console.error("[paystack-webhook] order lookup failed:", lookupError);
              return new Response("Order lookup failed", { status: 500 });
            }
            if (!existingOrder) return new Response("Order not found", { status: 404 });
            if (!["pending", "paid", "failed"].includes(String(existingOrder.status))) {
              return new Response("Order is not payable", { status: 409 });
            }
            if (Math.round(Number(existingOrder.amount_ngn) * 100) !== amountMinor) {
              console.warn(`[paystack-webhook] amount mismatch ref=${ref}`);
              return new Response("Verified amount mismatch", { status: 409 });
            }

            const productId = String(existingOrder.product_id);

            // The central payments ledger is the verified-success integration
            // point. Its database triggers create referral attribution,
            // revenue events, entitlement and fulfillment records idempotently.
            const meta = (event.data?.metadata ?? {}) as Record<string, unknown>;
            const feesMinor =
              typeof event.data?.fees === "number" &&
              Number.isSafeInteger(event.data.fees) &&
              event.data.fees >= 0 &&
              event.data.fees <= amountMinor
                ? event.data.fees
                : null;
            if (event.data?.fees != null && feesMinor == null) {
              return new Response("Invalid payment fee payload", { status: 400 });
            }

            let paymentUserId: string | null = null;
            if (existingOrder.user_id) {
              const { data: buyerProfile, error: buyerProfileError } = await supabaseAdmin
                .from("profiles")
                .select("id")
                .eq("id", existingOrder.user_id)
                .maybeSingle();
              if (buyerProfileError) {
                console.error("[paystack-webhook] buyer profile lookup failed:", buyerProfileError);
                return new Response("Buyer identity lookup failed", { status: 500 });
              }
              paymentUserId = buyerProfile?.id ?? null;
              if (!paymentUserId) {
                console.warn(`[paystack-webhook] no profile row for authenticated buyer ref=${ref}; referral attribution will be unavailable`);
              }
            }

            const providerPaidAt = event.data?.paid_at ?? event.data?.paidAt;
            const paidAt =
              typeof providerPaidAt === "string" && !Number.isNaN(Date.parse(providerPaidAt))
                ? providerPaidAt
                : new Date().toISOString();
            const paymentPayload = {
              user_id: paymentUserId,
              amount: amountNGN,
              currency: "NGN",
              status: "success",
              paystack_ref: ref,
              order_id: ref,
              customer_email: email ?? existingOrder.customer_email,
              gateway_response: event.data?.gateway_response ?? "Paystack charge.success",
              paid_at: paidAt,
              product_sku: productId,
              funnel_origin: typeof meta.funnel_origin === "string" ? meta.funnel_origin : "resoflex_store",
              gross_amount: amountMinor,
              gateway_fee: feesMinor,
              net_amount: feesMinor == null ? null : amountMinor - feesMinor,
              rsid: typeof meta.rsid === "string" ? meta.rsid : null,
              final_selling_price_ngn: amountNGN,
              metadata: {
                ...meta,
                store_order_id: existingOrder.id,
                order_reference: ref,
                payment_source: "store_resofit_fit",
              },
            };
            const { error: paymentError } = await supabaseAdmin
              .from("payments")
              .upsert(paymentPayload, { onConflict: "paystack_ref" });
            if (paymentError) {
              console.error("[paystack-webhook] central payment ledger write failed:", paymentError);
              return new Response("Payment ledger write failed; retry webhook", { status: 500 });
            }

            const priorPaystackData = existingOrder.paystack_data && typeof existingOrder.paystack_data === "object"
              ? existingOrder.paystack_data as Record<string, unknown>
              : {};
            if (existingOrder.status === "paid" && priorPaystackData.webhook_processed === true) {
              return new Response(JSON.stringify({ received: true, duplicate: true }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
              });
            }

            // The stored order is authoritative for SKU and amount. Never mint a
            // delivery token from untrusted Paystack metadata or a request Host header.

            if (existingOrder.status !== "paid") {
              let downloadUrl: string | null = null;
              let expiresAt: string | null = null;
              try {
                const { data: job } = await (supabaseAdmin as any)
                  .from("digital_product_delivery_jobs")
                  .select("status,output_bucket,output_path")
                  .eq("payment_reference", ref)
                  .eq("product_sku", productId)
                  .maybeSingle();
                if (job?.status === "ready" && job.output_bucket && job.output_path) {
                  downloadUrl = buildSignedAssetUrl(
                    process.env.RESOFIT_STORE_URL || "https://store.resofit.fit",
                    ref,
                    productId,
                  );
                  expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
                }
              } catch (e) {
                console.error("[paystack-webhook] delivery readiness lookup failed:", e);
              }

              const { data: paidOrder, error: updateError } = await supabaseAdmin
                .from("orders")
                .update({
                  status: "paid",
                  paystack_data: { ...(event.data as unknown as Record<string, unknown>), webhook_processed: true } as never,
                  download_url: downloadUrl,
                  download_expires_at: expiresAt,
                  customer_email: email ?? existingOrder.customer_email ?? undefined,
                })
                .eq("reference", ref)
                .in("status", ["pending", "failed"])
                .select("id,user_id,product_id,status")
                .maybeSingle();

              if (updateError) {
                console.error("[paystack-webhook] order update failed:", updateError);
                return new Response("Order update failed", { status: 500 });
              }
              if (!paidOrder) {
                const { data: latestOrder, error: latestError } = await supabaseAdmin
                  .from("orders")
                  .select("id,user_id,product_id,status")
                  .eq("reference", ref)
                  .maybeSingle();
                if (latestError || latestOrder?.status !== "paid") {
                  return new Response("Order state changed; retry webhook", { status: 409 });
                }
              }
            } else {
              const { error: markError } = await supabaseAdmin
                .from("orders")
                .update({
                  paystack_data: {
                    ...priorPaystackData,
                    ...(event.data as unknown as Record<string, unknown>),
                    webhook_processed: true,
                  } as never,
                })
                .eq("reference", ref)
                .eq("status", "paid");
              if (markError) {
                console.error("[paystack-webhook] idempotency marker failed:", markError);
                return new Response("Order marker update failed", { status: 500 });
              }
            }

            console.log(`[paystack-webhook] charge.success ref=${ref} amount=NGN${amountNGN}`);

            // Referral commissions and revenue events are written by the verified-success
            // database triggers on public.payments; do not write legacy wallet tables here.

            await forwardToMake("payment_success", {
              reference: ref,
              amountNGN,
              currency: "NGN",
              productId,
              sku: meta.sku ?? productId,
              quantity: meta.quantity ?? 1,
              rsid: meta.rsid ?? null,
              utm_source: meta.utm_source ?? null,
              utm_medium: meta.utm_medium ?? null,
              utm_campaign: meta.utm_campaign ?? null,
              utm_content: meta.utm_content ?? null,
              funnel_origin: meta.funnel_origin ?? null,
            });
            break;
          }
          case "charge.failed": {
            const ref = event.data?.reference;
            if (ref) {
              await supabaseAdmin.from("orders").update({ status: "failed" }).eq("reference", ref).eq("status", "pending");
            }
            const meta = (event.data?.metadata ?? {}) as Record<string, unknown>;
            await forwardToMake("payment_failed", {
              reference: ref,
              rsid: meta.rsid ?? null,
              utm_source: meta.utm_source ?? null,
              utm_campaign: meta.utm_campaign ?? null,
              funnel_origin: meta.funnel_origin ?? null,
            });
            console.log(`[paystack-webhook] charge.failed ref=${ref}`);
            break;
          }
          default:
            console.log(`[paystack-webhook] event=${event.event}`);
        }

        return new Response(JSON.stringify({ received: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
