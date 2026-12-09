import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { TacticalPanel } from "@/components/TacticalPanel";
import { GoldButton } from "@/components/GoldButton";
import { RouteHero } from "@/components/RouteHero";
import { RouteErrorBoundary, RouteSkeleton } from "@/components/RouteFallbacks";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { getWalletState } from "@/lib/wallet.functions";
import { ArrowUpRight, Share2 } from "lucide-react";
import { toast } from "sonner";
import heroWallet from "@/assets/hero-wallet.jpg";

export const Route = createFileRoute("/wallet")({
  component: Wallet,
  pendingComponent: () => <RouteSkeleton rows={3} />,
  errorComponent: ({ error, reset }) => <RouteErrorBoundary error={error} reset={reset} />,
  head: () => ({
    meta: [
      { title: "ResoFlex Wallet" },
      { name: "description", content: "View your wallet balance, referral activity and commission ledger." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});

function Wallet() {
  const { user, loading } = useAuth();
  const [state, setState] = useState<Awaited<ReturnType<typeof getWalletState>> | null>(null);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setFetching(true);
    setError(null);
    try {
      setState(await getWalletState());
    } catch (cause) {
      setState(null);
      setError(cause instanceof Error ? cause.message : "Wallet data is currently unavailable.");
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (!loading && user) void load();
  }, [loading, user]);

  if (loading) return <RouteSkeleton rows={3} />;
  if (!user)
    return (
      <div className="p-10 max-w-md mx-auto text-center">
        <p>Sign in to view your referral wallet.</p>
        <Link to="/login" className="mt-4 inline-block text-gold font-mono text-xs uppercase tracking-widest">→ Login</Link>
      </div>
    );

  if (fetching && !state) {
    return (
      <>
        <RouteHero eyebrow="WALLET" title="Your Wallet" subtitle="Loading verified account telemetry…" ctaLabel="Initialize" ctaHref="#wallet-vault" image={heroWallet} />
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-12 space-y-4">
          <Skeleton className="h-40 w-full !rounded-none bg-gold/10" />
          <div className="grid sm:grid-cols-3 gap-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 !rounded-none bg-gold/5" />)}</div>
          <Skeleton className="h-48 w-full !rounded-none bg-gold/5" />
        </div>
      </>
    );
  }

  if (error || !state) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold">Wallet data unavailable</h1>
        <p role="alert" className="mt-3 text-sm text-muted-foreground">{error ?? "No verified wallet response was received."}</p>
        <GoldButton className="mt-5" onClick={() => void load()}>Retry</GoldButton>
      </div>
    );
  }

  const balance = state.balance;
  const shareUrl = state.referralCode && typeof window !== "undefined"
    ? `${window.location.origin}/register?ref=${encodeURIComponent(state.referralCode)}`
    : "";

  return (
    <>
      <RouteHero eyebrow="WALLET · SETTLEMENT" title="Your Wallet" subtitle="Monitor your recorded balance, commission activity and referral records." ctaLabel="View wallet" ctaHref="#wallet-vault" image={heroWallet} />
      <div id="wallet-vault" className="mx-auto max-w-5xl px-4 sm:px-6 py-12">
        <div className="bg-[#121215] border border-gold/20 p-6 sm:p-8 relative overflow-hidden">
          <div className="absolute inset-0 telemetry-grid opacity-20" />
          <div className="relative">
            <div className="text-telemetry">AVAILABLE BALANCE</div>
            <div className="font-display font-bold text-3xl sm:text-4xl text-gold mt-2">{balance === null ? "NOT RECONCILED" : `₦${balance.toLocaleString()}`}</div>
            <div className="mt-6 flex flex-wrap gap-3">
              <GoldButton className="!rounded-none" onClick={() => toast.info("Withdrawal availability must be confirmed with support before payout.")}>
                <ArrowDownToLine className="size-4" /> Withdraw
              </GoldButton>
              {shareUrl && <GoldButton variant="outline" className="!rounded-none" onClick={async () => {
                try { await navigator.clipboard.writeText(shareUrl); toast.success("Referral link copied"); }
                catch { toast.error("Unable to copy referral link"); }
              }}><Share2 className="size-4" /> Copy referral link</GoldButton>}
            </div>
            {state.referralCode && <div className="mt-3 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">CODE · <span className="text-gold">{state.referralCode}</span></div>}
          </div>
        </div>
        <div className="grid sm:grid-cols-3 gap-3 mt-4">
          <TacticalPanel label="RECORDED THIS MONTH"><div className="font-display font-bold text-2xl text-gold">₦{state.thisMonth.toLocaleString()}</div></TacticalPanel>
          <TacticalPanel label="RECORDED TOTAL"><div className="font-display font-bold text-2xl text-gold">₦{state.allTime.toLocaleString()}</div></TacticalPanel>
          <TacticalPanel label="REFERRED ACCOUNTS"><div className="font-display font-bold text-2xl text-gold">{state.referralCount.toLocaleString()}</div></TacticalPanel>
        </div>
        <TacticalPanel label="COMMISSION LEDGER" status="LIVE" className="mt-4">
          {!state.transactions.length ? <p className="text-xs text-muted-foreground">No transactions are recorded yet.</p> : (
            <ul className="divide-y divide-gold/10">
              {state.transactions.map((transaction: any) => (
                <li key={transaction.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{transaction.note ?? transaction.kind}</div>
                    <div className="text-telemetry mt-0.5">{transaction.kind} · {new Date(transaction.created_at).toLocaleDateString()}</div>
                  </div>
                  <div className={`font-mono font-semibold text-sm shrink-0 ${Number(transaction.amount_ngn) >= 0 ? "text-gold" : "text-muted-foreground"}`}>
                    {Number(transaction.amount_ngn) >= 0 ? "+" : ""}₦{Number(transaction.amount_ngn).toLocaleString()}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </TacticalPanel>
        <div className="mt-6 text-xs text-muted-foreground">Commission totals reflect recorded referral attributions net of recorded reversals. A withdrawable balance is not asserted until a payout ledger is available.<ArrowUpRight className="size-3 inline ml-1" /></div>
      </div>
    </>
  );
}
