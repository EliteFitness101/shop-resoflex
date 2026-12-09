import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type AttributionRow = {
  id: string;
  commission_ngn: number | string;
  reversed_commission_ngn: number | string;
  created_at: string;
  status: string;
};

export const getWalletState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    // The production database contract uses profiles.ref_id and text profiles.referred_by.
    // Its commission source is chatb2k_referral_attributions, not wallet_transactions.
    const db = supabase as any;
    const adminDb = supabaseAdmin as any;
    const [{ data: profile, error: profileError }] = await Promise.all([
      db.from("profiles").select("ref_id").eq("id", userId).maybeSingle(),
    ]);

    if (profileError) throw new Error(`Wallet profile lookup failed: ${profileError.message}`);
    if (!profile) throw new Error("Wallet profile is unavailable for this account.");

    const referralCode = String(profile.ref_id ?? "");
    const { count: referralCount, error: referralError } = await adminDb
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("referred_by", referralCode);
    if (referralError) throw new Error(`Referral count lookup failed: ${referralError.message}`);

    const ledger: AttributionRow[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await db
        .from("chatb2k_referral_attributions")
        .select("id, commission_ngn, reversed_commission_ngn, created_at, status")
        .eq("referrer_id", userId)
        .order("created_at", { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Commission attribution lookup failed: ${error.message}`);
      const page = (data ?? []) as AttributionRow[];
      ledger.push(...page);
      if (page.length < pageSize) break;
    }

    const netCommission = (row: AttributionRow) =>
      Math.max(0, Number(row.commission_ngn) - Number(row.reversed_commission_ngn ?? 0));
    const now = new Date();
    const thisMonth = ledger
      .filter((row) => {
        const date = new Date(row.created_at);
        return date.getUTCFullYear() === now.getUTCFullYear() && date.getUTCMonth() === now.getUTCMonth();
      })
      .reduce((sum, row) => sum + netCommission(row), 0);
    const allTime = ledger.reduce((sum, row) => sum + netCommission(row), 0);

    return {
      // The production schema has no authoritative withdrawable-balance field or wallet ledger.
      // Do not synthesize an available balance from commission attribution records.
      balance: null as number | null,
      referralCode,
      thisMonth,
      allTime,
      transactions: ledger.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 50).map((row) => ({
        id: row.id,
        amount_ngn: netCommission(row),
        kind: "commission",
        note: row.status,
        created_at: row.created_at,
      })),
      referralCount: referralCount ?? 0,
    };
  });
