import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type AttributionRow = {
  commission_ngn: number | string;
  reversed_commission_ngn: number | string;
};

export const getAgentState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const db = supabase as any;
    const adminDb = supabaseAdmin as any;

    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("ref_id")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) throw new Error(`Agent profile lookup failed: ${profileError.message}`);
    if (!profile) throw new Error("Agent profile is unavailable for this account.");

    const referralCode = String(profile.ref_id ?? "");
    const { data: referredProfiles, count: referralCount, error: referralsError } = await adminDb
      .from("profiles")
      .select("id, full_name, created_at", { count: "exact" })
      .eq("referred_by", referralCode)
      .order("created_at", { ascending: false })
      .limit(100);

    if (referralsError) throw new Error(`Referral records lookup failed: ${referralsError.message}`);

    const commissions: AttributionRow[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await db
        .from("chatb2k_referral_attributions")
        .select("commission_ngn, reversed_commission_ngn")
        .eq("referrer_id", userId)
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Agent commission attribution lookup failed: ${error.message}`);
      const page = (data ?? []) as AttributionRow[];
      commissions.push(...page);
      if (page.length < pageSize) break;
    }

    return {
      referralCode,
      referralCount: referralCount ?? 0,
      lifetimeCommission: commissions.reduce(
        (sum, row) => sum + Math.max(0, Number(row.commission_ngn) - Number(row.reversed_commission_ngn ?? 0)),
        0,
      ),
      // No withdrawable-balance ledger or profile balance exists in the live schema.
      walletBalance: null as number | null,
      referrals: (referredProfiles ?? []).map((row: { id: string; full_name: string | null; created_at: string }) => ({
        id: row.id,
        accountLabel: `Member · ${row.id.slice(0, 8)}`,
        joinedAt: row.created_at,
      })),
    };
  });
