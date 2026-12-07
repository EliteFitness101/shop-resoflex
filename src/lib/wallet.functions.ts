import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getWalletState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [profile, referrals, attributions, roles, application, payouts, minimum] = await Promise.all([
      supabase.from("profiles").select("ref_id").eq("id", userId).maybeSingle(),
      supabase.from("referrals").select("id,created_at").eq("referrer_id", userId).order("created_at", { ascending: false }).limit(500),
      supabase.from("chatb2k_referral_attributions").select("id,product_sku,commission_ngn,reversed_commission_ngn,status,created_at,refund_status").eq("referrer_id", userId).order("created_at", { ascending: false }).limit(500),
      supabase.from("user_roles").select("role").eq("user_id", userId),
      supabase.from("chatb2k_affiliate_applications").select("status,created_at,review_note").eq("user_id", userId).maybeSingle(),
      supabase.from("chatb2k_affiliate_payout_requests").select("id,amount_ngn,status,requested_at,reviewed_at,paid_at,provider_reference").eq("user_id", userId).order("requested_at", { ascending: false }).limit(50),
      supabase.rpc("chatb2k_get_affiliate_payout_minimum"),
    ]);
    if (profile.error || referrals.error || attributions.error || roles.error || application.error || payouts.error || minimum.error) {
      throw new Error("Unable to load the affiliate ledger");
    }
    const commissions = attributions.data ?? [];
    const roleNames = (roles.data ?? []).map((row) => row.role);
    const isAffiliate = (roleNames.includes("referrer") || roleNames.includes("ambassador")) && !["rejected", "suspended"].includes(application.data?.status ?? "");
    const net = (item: (typeof commissions)[number]) => Math.max(0, Number(item.commission_ngn ?? 0) - Number(item.reversed_commission_ngn ?? 0));
    return {
      referralCode: profile.data?.ref_id ?? "",
      isAffiliate,
      application: application.data ?? null,
      referralCount: referrals.data?.length ?? 0,
      commissions,
      commissionRecordCount: commissions.length,
      recordedCommissionNGN: commissions.reduce((sum, item) => sum + net(item), 0),
      approvedCommissionNGN: commissions.filter((item) => item.status === "approved").reduce((sum, item) => sum + net(item), 0),
      recoveryHold: commissions.some((item) => item.status === "recovery_required"),
      payoutRequests: payouts.data ?? [],
      payoutMinimumNGN: Number(minimum.data ?? 5000),
    };
  });

export const requestAffiliatePayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("chatb2k_request_affiliate_payout");
    if (error) throw new Error(error.message);
    return { requestId: data as string };
  });
