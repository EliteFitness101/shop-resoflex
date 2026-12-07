import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const adminDecision = z.enum(["approved", "rejected", "suspended"]);

export const getAffiliateAdminState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: adminRole, error: roleError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();
    if (roleError || !adminRole) throw new Error("Admin only");

    const [applications, commissions, payouts] = await Promise.all([
      supabase.from("chatb2k_affiliate_applications")
        .select("id,user_id,status,application_note,review_note,created_at,reviewed_at")
        .order("created_at", { ascending: false }).limit(100),
      supabase.from("chatb2k_referral_attributions")
        .select("id,payment_id,referrer_id,referred_id,product_sku,eligible_amount_ngn,rate_bps,commission_ngn,reversed_commission_ngn,status,created_at,refund_status,recovery_resolution")
        .order("created_at", { ascending: false }).limit(200),
      supabase.from("chatb2k_affiliate_payout_requests")
        .select("id,user_id,amount_ngn,status,requested_at,reviewed_at,paid_at,provider_reference,review_note")
        .order("created_at", { ascending: false }).limit(100),
    ]);
    if (applications.error) throw new Error("Unable to load affiliate applications");
    if (commissions.error) throw new Error("Unable to load commission review queue");
    if (payouts.error) throw new Error("Unable to load payout requests");
    return {
      applications: applications.data ?? [],
      commissions: commissions.data ?? [],
      payouts: payouts.data ?? [],
    };
  });

export const reviewAffiliateApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => z.object({
    userId: z.string().uuid(),
    decision: adminDecision,
    note: z.string().max(2000).optional(),
  }).parse(value))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("chatb2k_review_affiliate_application", {
      p_user_id: data.userId,
      p_decision: data.decision,
      p_note: data.note ?? null,
    });
    if (error) throw new Error(error.message);
    return { id: result };
  });

export const reviewAffiliateCommission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => z.object({
    attributionId: z.string().uuid(),
    decision: z.enum(["approved", "rejected"]),
    note: z.string().max(2000).optional(),
  }).parse(value))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("chatb2k_review_affiliate_commission", {
      p_attribution_id: data.attributionId,
      p_decision: data.decision,
      p_note: data.note ?? null,
    });
    if (error) throw new Error(error.message);
    return { id: result };
  });

export const reviewAffiliatePayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => z.object({
    requestId: z.string().uuid(),
    decision: z.enum(["approved", "rejected"]),
    note: z.string().max(2000).optional(),
  }).parse(value))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("chatb2k_review_affiliate_payout", {
      p_request_id: data.requestId,
      p_decision: data.decision,
      p_note: data.note ?? null,
    });
    if (error) throw new Error(error.message);
    return { id: result };
  });

export const recordAffiliatePayoutPaid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => z.object({
    requestId: z.string().uuid(),
    providerReference: z.string().trim().min(4).max(160),
    note: z.string().max(2000).optional(),
  }).parse(value))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("chatb2k_record_affiliate_payout_paid", {
      p_request_id: data.requestId,
      p_provider_reference: data.providerReference,
      p_note: data.note ?? null,
    });
    if (error) throw new Error(error.message);
    return { id: result };
  });

export const resolveAffiliateRecovery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => z.object({
    attributionId: z.string().uuid(),
    resolution: z.enum(["recovered", "waived"]),
    note: z.string().trim().min(8).max(2000),
  }).parse(value))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("chatb2k_resolve_affiliate_recovery", {
      p_attribution_id: data.attributionId,
      p_resolution: data.resolution,
      p_note: data.note,
    });
    if (error) throw new Error(error.message);
    return { id: result };
  });
