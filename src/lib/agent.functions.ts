import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type CommissionRow = { amount_ngn: number | string; created_at: string };

function maskEmail(email: string | null): string {
  if (!email) return "Operator";
  const [local, domain] = email.split("@");
  if (!domain) return "Operator";
  return `${local.slice(0, 2)}***@${domain}`;
}

export const getAgentState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: profile, error: profileError }, { data: referredProfiles, count: referralCount, error: referralsError }] =
      await Promise.all([
        supabase.from("profiles").select("wallet_balance_ngn, referral_code").eq("id", userId).maybeSingle(),
        // Profiles RLS intentionally limits ordinary users to their own row.
        // The service-role read is narrowly constrained to this authenticated user's referral ID.
        supabaseAdmin
          .from("profiles")
          .select("id, email, created_at", { count: "exact" })
          .eq("referred_by", userId)
          .order("created_at", { ascending: false })
          .limit(100),
      ]);

    if (profileError) throw new Error(`Agent profile lookup failed: ${profileError.message}`);
    if (!profile) throw new Error("Agent profile is unavailable for this account.");
    if (referralsError) throw new Error(`Referral records lookup failed: ${referralsError.message}`);

    const commissions: CommissionRow[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase
        .from("wallet_transactions")
        .select("amount_ngn, created_at")
        .eq("user_id", userId)
        .eq("kind", "commission")
        .order("created_at", { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Agent commission ledger lookup failed: ${error.message}`);
      const page = (data ?? []) as CommissionRow[];
      commissions.push(...page);
      if (page.length < pageSize) break;
    }

    return {
      referralCode: profile.referral_code ?? "",
      referralCount: referralCount ?? 0,
      lifetimeCommission: commissions.reduce((sum, row) => sum + Number(row.amount_ngn), 0),
      walletBalance: Number(profile.wallet_balance_ngn ?? 0),
      referrals: (referredProfiles ?? []).map((row) => ({
        id: row.id,
        email: maskEmail(row.email),
        joinedAt: row.created_at,
      })),
    };
  });
