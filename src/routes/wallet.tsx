import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { TacticalPanel } from "@/components/TacticalPanel";
import { RouteHero } from "@/components/RouteHero";
import { RouteErrorBoundary, RouteSkeleton } from "@/components/RouteFallbacks";
import { useAuth } from "@/hooks/use-auth";
import { getWalletState, requestAffiliatePayout } from "@/lib/wallet.functions";
import { Share2, Wallet, Clock3 } from "lucide-react";
import { toast } from "sonner";
import heroWallet from "@/assets/hero-wallet.jpg";

export const Route = createFileRoute("/wallet")({
  component: WalletPage,
  pendingComponent: () => <RouteSkeleton rows={3} />,
  errorComponent: ({ error, reset }) => <RouteErrorBoundary error={error} reset={reset} />,
  head: () => ({
    meta: [
      { title: "Affiliate Wallet & Payout Requests — ResoFlex" },
      { name: "description", content: "Approved affiliate commissions and manually reviewed payout requests." },
    ],
    links: [{ rel: "canonical", href: "/wallet" }],
  }),
});

function WalletPage() {
  const { user, loading } = useAuth();
  const [state, setState] = useState<Awaited<ReturnType<typeof getWalletState>> | null>(null);
  const [fetching, setFetching] = useState(false);
  const [requesting, setRequesting] = useState(false);

  const reload = async () => {
    setFetching(true);
    try {
      setState(await getWalletState());
    } catch (error) {
      setState(null);
      toast.error(error instanceof Error ? error.message : "Unable to load affiliate wallet");
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (!loading && user) void reload();
  }, [loading, user]);

  if (loading || (user && fetching && !state)) return <RouteSkeleton rows={3} />;
  if (!user) return <div className="mx-auto max-w-lg px-4 py-20 text-center">Sign in to view affiliate commissions and payout requests.</div>;
  if (!state) return <div className="mx-auto max-w-lg px-4 py-20 text-center text-muted-foreground">Affiliate ledger unavailable. Refresh to retry.</div>;

  const shareUrl = state.isAffiliate && state.referralCode
    ? `https://store.resofit.fit/?ref=${encodeURIComponent(state.referralCode)}`
    : "";
  const canRequest = state.isAffiliate && !state.recoveryHold && state.approvedCommissionNGN >= state.payoutMinimumNGN;

  const requestPayout = async () => {
    setRequesting(true);
    try {
      const result = await requestAffiliatePayout();
      toast.success(`Payout request ${result.requestId.slice(0, 8)} submitted for review`);
      await reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Payout request could not be submitted");
    } finally {
      setRequesting(false);
    }
  };

  return (
    <>
      <RouteHero
        eyebrow="COMMISSION LEDGER"
        title="Affiliate Wallet"
        subtitle="A transparent ledger of approved commissions and payout requests. Payouts require administrator review and manual provider confirmation."
        ctaLabel="View Wallet Records"
        ctaHref="#wallet-vault"
        image={heroWallet}
      />
      <div id="wallet-vault" className="mx-auto max-w-5xl px-4 sm:px-6 py-12">
        <div className="grid sm:grid-cols-3 gap-3">
          <TacticalPanel label="ATTRIBUTED REFERRALS"><div className="font-display font-bold text-2xl text-gold">{state.referralCount}</div></TacticalPanel>
          <TacticalPanel label="COMMISSION RECORDS"><div className="font-display font-bold text-2xl text-gold">{state.commissionRecordCount}</div></TacticalPanel>
          <TacticalPanel label="NET RECORDED COMMISSION"><div className="font-display font-bold text-2xl text-gold">₦{state.recordedCommissionNGN.toLocaleString()}</div><div className="text-xs text-muted-foreground mt-1">After recorded reversals; not an automatically withdrawable balance</div></TacticalPanel>
        </div>

        {shareUrl && <TacticalPanel label="REFERRAL LINK" className="mt-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <code className="text-xs break-all text-muted-foreground">{shareUrl}</code>
            <button className="inline-flex items-center gap-2 border border-gold/30 px-4 py-2 text-sm text-gold" onClick={() => {
              navigator.clipboard?.writeText(shareUrl);
              toast.success("Referral link copied");
            }}><Share2 className="size-4" />Copy referral link</button>
          </div>
        </TacticalPanel>}

        <div className="grid sm:grid-cols-2 gap-3 mt-4">
          <TacticalPanel label="APPROVED COMMISSION"><div className="font-display font-bold text-2xl text-gold">₦{state.approvedCommissionNGN.toLocaleString()}</div></TacticalPanel>
          <TacticalPanel label="PAYOUT MINIMUM"><div className="font-display font-bold text-2xl text-gold">₦{state.payoutMinimumNGN.toLocaleString()}</div><div className="text-xs text-muted-foreground mt-1">Read from active commission rules</div></TacticalPanel>
        </div>

        {state.recoveryHold && <div className="mt-4 border border-amber-500/30 bg-amber-500/5 rounded-lg p-4 text-sm text-amber-200">
          A refund or payout recovery hold is active. New payout requests are blocked until an administrator resolves it.
        </div>}

        <TacticalPanel label="PAYOUT REQUEST" status={state.isAffiliate ? "CONTROLLED" : "AFFILIATE APPROVAL REQUIRED"} className="mt-4">
          {state.isAffiliate ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">Request all currently approved, unreserved commissions once the active minimum is met. An administrator must approve the request and manually confirm any external transfer.</p>
              <button disabled={!canRequest || requesting} onClick={requestPayout} className="inline-flex items-center justify-center gap-2 border border-gold/40 px-4 py-2 text-sm text-gold disabled:opacity-40">
                <Wallet className="size-4" /> {requesting ? "Submitting…" : "Request payout"}
              </button>
            </div>
          ) : <p className="text-sm text-muted-foreground">Affiliate access is not active on this account. Apply from the Agents page before requesting payouts.</p>}
          {state.isAffiliate && !state.recoveryHold && state.approvedCommissionNGN < state.payoutMinimumNGN && (
            <p className="mt-2 text-xs text-muted-foreground">Approved commission has not reached the current payout minimum.</p>
          )}
        </TacticalPanel>

        <TacticalPanel label="PAYOUT REQUEST HISTORY" className="mt-4">
          {state.payoutRequests.length ? (
            <ul className="divide-y divide-gold/10">{state.payoutRequests.map((item) => (
              <li key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div><div className="font-mono text-xs">Request {item.id.slice(0, 8)}… · {item.status}</div>
                  <div className="text-telemetry mt-1">{new Date(item.requested_at).toLocaleDateString()}</div>
                  {item.provider_reference && <div className="text-xs text-muted-foreground mt-1">Provider reference: {item.provider_reference}</div>}
                </div>
                <div className="font-mono text-gold">₦{Number(item.amount_ngn).toLocaleString()}</div>
              </li>
            ))}</ul>
          ) : <p className="text-sm text-muted-foreground">No payout requests have been submitted.</p>}
        </TacticalPanel>

        <TacticalPanel label="COMMISSION ACTIVITY" status="LEDGER READ" className="mt-4">
          {state.commissions.length ? (
            <ul className="divide-y divide-gold/10">{state.commissions.map((item) => {
              const net = Math.max(0, Number(item.commission_ngn ?? 0) - Number(item.reversed_commission_ngn ?? 0));
              return <li key={item.id} className="py-3 flex flex-wrap justify-between gap-3">
                <div><div className="text-sm font-medium">{item.product_sku ?? "Commerce attribution"}</div>
                  <div className="text-telemetry mt-1">{item.status} · {new Date(item.created_at).toLocaleDateString()}{item.refund_status ? ` · refund ${item.refund_status}` : ""}</div>
                </div>
                <div className="font-mono text-gold">₦{net.toLocaleString()}</div>
              </li>;
            })}</ul>
          ) : <p className="text-sm text-muted-foreground">No commission attribution records are currently available for this account.</p>}
        </TacticalPanel>
        <p className="mt-6 text-xs text-muted-foreground"><Clock3 className="inline size-3 mr-1" />No automatic transfer is enabled. A payout is recorded as paid only after an administrator enters a provider reference following manual confirmation.</p>
      </div>
    </>
  );
}
