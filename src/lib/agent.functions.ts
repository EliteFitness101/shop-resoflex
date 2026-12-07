import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getAgentState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [profileResult, referralResult, attributionResult] = await Promise.all([
      supabase.from("profiles").select("ref_id").eq("id", userId).maybeSingle(),
      supabase.from("referrals").select("id,referred_id,created_at").eq("referrer_id", userId).order("created_at", { ascending: false }).limit(500),
      supabase.from("chatb2k_referral_attributions").select("id,product_sku,commission_ngn,status,created_at").eq("referrer_id", userId).order("created_at", { ascending: false }).limit(500),
    ]);
    if (profileResult.error) throw new Error("Unable to load your referral profile");
    if (referralResult.error) throw new Error("Unable to load your referral records");
    if (attributionResult.error) throw new Error("Unable to load your commission records");

    const commissions = attributionResult.data ?? [];
    return {
      referralCode: profileResult.data?.ref_id ?? "",
      referrals: referralResult.data ?? [],
      commissions,
      commissionRecordCount: commissions.length,
      recordedCommissionNGN: commissions.reduce((sum, item) => sum + Number(item.commission_ngn ?? 0), 0),
    };
  });
