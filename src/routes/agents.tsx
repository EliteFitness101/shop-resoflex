import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { TacticalPanel } from "@/components/TacticalPanel";
import { RouteHero } from "@/components/RouteHero";
import { RouteErrorBoundary, RouteSkeleton } from "@/components/RouteFallbacks";
import { useAuth } from "@/hooks/use-auth";
import { getAgentState, submitAffiliateApplication } from "@/lib/agent.functions";
import { Copy, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import heroAgents from "@/assets/hero-agents.jpg";

export const Route = createFileRoute("/agents")({
  component: Agents,
  pendingComponent: () => <RouteSkeleton rows={3} />,
  errorComponent: ({ error, reset }) => <RouteErrorBoundary error={error} reset={reset} />,
  head: () => ({
    meta: [
      { title: "ResoFlex Affiliate Network" },
      { name: "description", content: "Verified affiliate enrollment, referral attribution and commission records." },
    ],
    links: [{ rel: "canonical", href: "/agents" }],
  }),
});

function Agents() {
  const { user, loading } = useAuth();
  const [state, setState] = useState<Awaited<ReturnType<typeof getAgentState>> | null>(null);
  const [fetching, setFetching] = useState(false);
  const [applying, setApplying] = useState(false);

  const reload = async () => {
    setFetching(true);
    try {
      setState(await getAgentState());
    } catch (error) {
      setState(null);
      toast.error(error instanceof Error ? error.message : "Unable to load affiliate records");
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (!loading && user) void reload();
  }, [loading, user]);

  if (loading || (user && fetching && !state)) return <RouteSkeleton rows={3} />;
  if (!user) return <div className="mx-auto max-w-lg px-4 py-20 text-center">Sign in to apply for affiliate access and view your records.</div>;
  if (!state) return <div className="mx-auto max-w-lg px-4 py-20 text-center text-muted-foreground">Affiliate ledger unavailable. Refresh to retry.</div>;

  const link = state.isAffiliate && state.referralCode
    ? `https://store.resofit.fit/?ref=${encodeURIComponent(state.referralCode)}`
    : "";
  const applicationStatus = state.application?.status ?? null;

  const apply = async () => {
    setApplying(true);
    try {
      const result = await submitAffiliateApplication({ data: { note: "ResoFlex affiliate programme application" } });
      toast.success(result.status === "pending" ? "Affiliate application submitted for review" : `Application status: ${result.status}`);
      await reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Application could not be submitted");
    } finally {
      setApplying(false);
    }
  };

  return (
    <>
      <RouteHero
        eyebrow="AFFILIATE NETWORK"
        title="ResoFlex Affiliate Programme"
        subtitle="Verified referrals, rule-based commissions and controlled payout requests. Affiliate access requires approval; earnings are never simulated."
        ctaLabel="View Affiliate Records"
        ctaHref="#agent-console"
        image={heroAgents}
      />
      <div id="agent-console" className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        {!state.isAffiliate && (
          <TacticalPanel label="AFFILIATE ENROLLMENT" status={applicationStatus?.toUpperCase() ?? "APPLICATION REQUIRED"} className="mb-4">
            {applicationStatus === "pending" ? (
              <p className="text-sm text-muted-foreground">Your application is awaiting administrator review. Referral commissions are not enabled until the referrer role is approved.</p>
            ) : applicationStatus === "rejected" || applicationStatus === "suspended" ? (
              <p className="text-sm text-muted-foreground">Affiliate access is currently {applicationStatus}. Contact the ResoFit administrator for review.</p>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">Apply to activate referral sharing and commission attribution. Approval is required before commissions can accrue.</p>
                <button disabled={applying} onClick={apply} className="inline-flex items-center justify-center gap-2 border border-gold/40 px-4 py-2 text-sm text-gold disabled:opacity-50">
                  <UserPlus className="size-4" /> {applying ? "Submitting…" : "Apply for affiliate access"}
                </button>
              </div>
            )}
            {state.application?.review_note && <p className="mt-3 text-xs text-muted-foreground">Review note: {state.application.review_note}</p>}
          </TacticalPanel>
        )}

        <div className="grid sm:grid-cols-3 gap-3">
          <TacticalPanel label="ATTRIBUTED REFERRALS">
            <div className="font-display font-bold text-3xl text-gold">{state.referrals.length}</div>
          </TacticalPanel>
          <TacticalPanel label="COMMISSION RECORDS">
            <div className="font-display font-bold text-3xl text-gold">{state.commissionRecordCount}</div>
          </TacticalPanel>
          <TacticalPanel label="NET RECORDED COMMISSION">
            <div className="font-display font-bold text-2xl text-gold">₦{state.recordedCommissionNGN.toLocaleString()}</div>
            <div className="text-xs text-muted-foreground mt-1">Ledger total after recorded reversals; not a cash balance</div>
          </TacticalPanel>
        </div>

        <TacticalPanel label="REFERRAL LINK" status={link ? "ACTIVE AFFILIATE" : "LOCKED"} className="mt-4">
          {link ? (
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <code className="flex-1 font-mono text-sm bg-background/60 border border-gold/15 px-3 py-2.5 truncate">{link}</code>
              <button className="inline-flex items-center justify-center gap-2 border border-gold/30 px-4 py-2 text-sm text-gold" onClick={() => {
                navigator.clipboard?.writeText(link);
                toast.success("Referral link copied");
              }}><Copy className="size-4" />Copy</button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Referral sharing activates only after administrator approval of your affiliate application.</p>
          )}
        </TacticalPanel>

        <div className="grid sm:grid-cols-3 gap-3 mt-4">
          <TacticalPanel label="PENDING REVIEW"><div className="font-display font-bold text-2xl text-gold">₦{state.pendingCommissionNGN.toLocaleString()}</div></TacticalPanel>
          <TacticalPanel label="APPROVED FOR PAYOUT"><div className="font-display font-bold text-2xl text-gold">₦{state.approvedCommissionNGN.toLocaleString()}</div></TacticalPanel>
          <TacticalPanel label="PAID COMMISSIONS"><div className="font-display font-bold text-2xl text-gold">₦{state.paidCommissionNGN.toLocaleString()}</div></TacticalPanel>
        </div>

        {state.recoveryHold && (
          <div className="mt-4 border border-amber-500/30 bg-amber-500/5 rounded-lg p-4 text-sm text-amber-200">
            <ShieldCheck className="inline size-4 mr-2" />A refund or payout recovery is under review. New payout requests are blocked until an administrator resolves the ledger hold.
          </div>
        )}

        <TacticalPanel label="REFERRAL RECORDS" className="mt-4">
          {state.referrals.length ? (
            <ul className="divide-y divide-gold/10">{state.referrals.map((item) => (
              <li key={item.id} className="py-3 flex justify-between gap-3 text-sm">
                <span className="font-mono text-xs">Referral {item.referred_id.slice(0, 8)}…</span>
                <span className="text-muted-foreground">{new Date(item.created_at).toLocaleDateString()}</span>
              </li>
            ))}</ul>
          ) : <p className="text-sm text-muted-foreground">No referral records are currently attributed to this account.</p>}
        </TacticalPanel>

        <TacticalPanel label="COMMISSION ATTRIBUTIONS" className="mt-4">
          {state.commissions.length ? (
            <ul className="divide-y divide-gold/10">{state.commissions.map((item) => {
              const net = Math.max(0, Number(item.commission_ngn ?? 0) - Number(item.reversed_commission_ngn ?? 0));
              return <li key={item.id} className="py-3 flex flex-wrap justify-between gap-3 text-sm">
                <span><span className="font-mono text-xs">{item.product_sku ?? "Commerce attribution"}</span>
                  <span className="block text-telemetry mt-1">{item.status} · {new Date(item.created_at).toLocaleDateString()}{item.refund_status ? ` · refund ${item.refund_status}` : ""}</span></span>
                <span className="font-mono text-gold">₦{net.toLocaleString()}</span>
              </li>;
            })}</ul>
          ) : <p className="text-sm text-muted-foreground">No commission attribution records are available. No sample or simulated earnings are shown.</p>}
        </TacticalPanel>
      </div>
    </>
  );
}
