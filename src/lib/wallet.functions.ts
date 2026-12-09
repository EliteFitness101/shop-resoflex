import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type WalletLedgerRow = { amount_ngn: number | string; kind: string; created_at: string };

export const getWalletState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const [{ data: profile, error: profileError }, { count: referralCount, error: referralError }] =
      await Promise.all([
        supabase.from("profiles").select("wallet_balance_ngn, referral_code").eq("id", userId).maybeSingle(),
        supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }).eq("referred_by", userId),
      ]);

    if (profileError) throw new Error(`Wallet profile lookup failed: ${profileError.message}`);
    if (!profile) throw new Error("Wallet profile is unavailable for this account.");
    if (referralError) throw new Error(`Referral count lookup failed: ${referralError.message}`);

    // Aggregate the complete ledger in bounded pages; the UI transaction list remains limited.
    const ledger: WalletLedgerRow[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase
        .from("wallet_transactions")
        .select("amount_ngn, kind, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Wallet ledger lookup failed: ${error.message}`);
      const page = (data ?? []) as WalletLedgerRow[];
      ledger.push(...page);
      if (page.length < pageSize) break;
    }

    const now = new Date();
    const thisMonth = ledger
      .filter((t) => {
        const date = new Date(t.created_at);
        const isEarning = t.kind === "commission" || t.kind === "bonus";
        return isEarning && date.getUTCFullYear() === now.getUTCFullYear() && date.getUTCMonth() === now.getUTCMonth();
      })
      .reduce((sum, t) => sum + Number(t.amount_ngn), 0);
    const allTime = ledger
      .filter((t) => t.kind === "commission" || t.kind === "bonus")
      .reduce((sum, t) => sum + Number(t.amount_ngn), 0);

    const { data: transactions, error: transactionsError } = await supabase
      .from("wallet_transactions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (transactionsError) throw new Error(`Recent wallet transactions lookup failed: ${transactionsError.message}`);

    return {
      balance: Number(profile.wallet_balance_ngn ?? 0),
      referralCode: profile.referral_code ?? "",
      thisMonth,
      allTime,
      transactions: transactions ?? [],
      referralCount: referralCount ?? 0,
    };
  });
