import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getAgentState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [profile, referrals, attributions, roles, application, payouts] = await Promise.all([
      supabase.from("profiles").select("ref_id,referred_by").eq("id", userId).maybeSingle(),
      supabase.from("referrals").select("id,referred_id,created_at").eq("referrer_id", userId).order("created_at", { ascending: false }).limit(500),
      supabase.from("chatb2k_referral_attributions").select("id,payment_id,product_sku,eligible_amount_ngn,commission_ngn,reversed_commission_ngn,status,refund_status,created_at").eq("referrer_id", userId).order("created_at", { ascending: false }).limit(500),
      supabase.from("user_roles").select("role").eq("user_id", userId),
      supabase.from("chatb2k_affiliate_applications").select("id,status,created_at,review_note").eq("user_id", userId).maybeSingle(),
      supabase.from("chatb2k_affiliate_payout_requests").select("id,amount_ngn,status,requested_at,reviewed_at,paid_at,provider_reference").eq("user_id", userId).order("requested_at", { ascending: false }).limit(50),
    ]);
    if (profile.error) throw new Error("Unable to load your referral profile");
    if (referrals.error) throw new Error("Unable to load your referral records");
    if (attributions.error) throw new Error("Unable to load your commission records");
    if (roles.error) throw new Error("Unable to verify affiliate access");
    if (application.error) throw new Error("Unable to load your affiliate application");
    if (payouts.error) throw new Error("Unable to load payout requests");

    const commissions = attributions.data ?? [];
    const roleNames = (roles.data ?? []).map((row) => row.role);
    const isAffiliate = (roleNames.includes("referrer") || roleNames.includes("ambassador")) && !["rejected", "suspended"].includes(application.data?.status ?? "");
    const netCommission = (item: (typeof commissions)[number]) =>
      Math.max(0, Number(item.commission_ngn ?? 0) - Number(item.reversed_commission_ngn ?? 0));
    return {
      referralCode: profile.data?.ref_id ?? "",
      referredBy: profile.data?.referred_by ?? null,
      isAffiliate,
      affiliateRole: roleNames.includes("ambassador") ? "ambassador" : roleNames.includes("referrer") ? "referrer" : null,
      application: application.data ?? null,
      referrals: referrals.data ?? [],
      commissions,
      commissionRecordCount: commissions.length,
      recordedCommissionNGN: commissions.reduce((sum, item) => sum + netCommission(item), 0),
      pendingCommissionNGN: commissions.filter((item) => ["pending", "disputed", "partially_reversed"].includes(item.status)).reduce((sum, item) => sum + netCommission(item), 0),
      approvedCommissionNGN: commissions.filter((item) => item.status === "approved").reduce((sum, item) => sum + netCommission(item), 0),
      paidCommissionNGN: commissions.filter((item) => item.status === "paid").reduce((sum, item) => sum + netCommission(item), 0),
      recoveryHold: commissions.some((item) => item.status === "recovery_required"),
      payoutRequests: payouts.data ?? [],
    };
  });

export const submitAffiliateApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value) => z.object({ note: z.string().max(1000).optional() }).parse(value))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: applicationId, error } = await supabase.rpc("chatb2k_apply_for_affiliate", {
      p_application_note: data.note?.trim() || null,
    });
    if (error) throw new Error(error.message);
    const { data: application, error: readError } = await supabase
      .from("chatb2k_affiliate_applications").select("status").eq("id", applicationId).single();
    if (readError) throw new Error("Application was submitted but its status could not be confirmed");
    return { status: application.status };
  });
