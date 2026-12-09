import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { TacticalPanel } from "@/components/TacticalPanel";
import { GoldButton } from "@/components/GoldButton";
import { RouteHero } from "@/components/RouteHero";
import { RouteErrorBoundary, RouteSkeleton } from "@/components/RouteFallbacks";
import { useAuth } from "@/hooks/use-auth";
import { getAgentState } from "@/lib/agent.functions";
import { Copy, Radio } from "lucide-react";
import { toast } from "sonner";
import heroAgents from "@/assets/hero-agents.jpg";

export const Route = createFileRoute("/agents")({
  component: Agents,
  pendingComponent: () => <RouteSkeleton rows={3} />,
  errorComponent: ({ error, reset }) => <RouteErrorBoundary error={error} reset={reset} />,
  head: () => ({
    meta: [
      { title: "ResoFlex Agent Network" },
      { name: "description", content: "View your verified referrals and commission ledger." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});

function Agents() {
  const { user, loading } = useAuth();
  const [state, setState] = useState<Awaited<ReturnType<typeof getAgentState>> | null>(null);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setFetching(true);
    setError(null);
    try {
      setState(await getAgentState());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load agent records.");
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (!loading && user) void load();
  }, [loading, user]);

  const link = state?.referralCode && typeof window !== "undefined"
    ? `${window.location.origin}/register?ref=${encodeURIComponent(state.referralCode)}`
    : "";

  if (loading) return <RouteSkeleton rows={3} />;
  if (!user) return <div className="p-10 max-w-md mx-auto text-center">Sign in to view your agent dashboard.</div>;

  return (
    <>
      <RouteHero
        eyebrow="AGENT NETWORK"
        title="Your Referral Dashboard"
        subtitle="Review referrals and commission totals recorded against your authenticated account."
        ctaLabel="View referrals"
        ctaHref="#agent-console"
        image={heroAgents}
      />
      <div id="agent-console" className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        {error && (
          <div role="alert" className="mb-4 border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
            <p>Agent records are currently unavailable. No sample figures are displayed.</p>
            <p className="mt-1 text-xs text-muted-foreground">{error}</p>
            <GoldButton className="mt-3" onClick={() => void load()}>Retry</GoldButton>
          </div>
        )}
        {fetching && !state ? (
          <RouteSkeleton rows={3} />
        ) : state ? (
          <>
            <div className="grid sm:grid-cols-3 gap-3">
              <TacticalPanel label="VERIFIED REFERRALS">
                <div className="font-display font-bold text-3xl text-gold">{state.referralCount.toLocaleString()}</div>
              </TacticalPanel>
              <TacticalPanel label="RECORDED COMMISSIONS">
                <div className="font-display font-bold text-3xl text-gold">₦{state.lifetimeCommission.toLocaleString()}</div>
              </TacticalPanel>
              <TacticalPanel label="WALLET BALANCE">
                <div className="font-display font-bold text-xl text-gold">{state.walletBalance === null ? "NOT RECONCILED" : `₦${state.walletBalance.toLocaleString()}`}</div><p className="mt-1 text-[10px] text-muted-foreground">No withdrawable-balance ledger is published.</p>
              </TacticalPanel>
            </div>

            <TacticalPanel label="PERSONAL REFERRAL LINK" status={link ? "AVAILABLE" : "NOT SET"} className="mt-4">
              {link ? (
                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                  <code className="flex-1 font-mono text-sm bg-background/60 border border-gold/15 px-3 py-2.5 truncate">{link}</code>
                  <GoldButton className="!rounded-none" onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(link);
                      toast.success("Referral link copied");
                    } catch {
                      toast.error("Unable to copy referral link");
                    }
                  }}>
                    <Copy className="size-4" /> Copy
                  </GoldButton>
                </div>
              ) : <p className="text-sm text-muted-foreground">No referral code is assigned to this account.</p>}
            </TacticalPanel>

            <TacticalPanel label="REFERRED ACCOUNTS" className="mt-4">
              {!state.referrals.length ? (
                <p className="text-xs text-muted-foreground">No referred accounts are recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="text-telemetry text-left">
                      <th className="font-normal py-2 px-1">ACCOUNT</th>
                      <th className="font-normal py-2 px-1">JOINED</th>
                      <th className="font-normal py-2 px-1">RECORD</th>
                    </tr></thead>
                    <tbody className="divide-y divide-gold/10">
                      {state.referrals.map((referral) => (
                        <tr key={referral.id}>
                          <td className="py-3 px-1 font-mono text-xs">{referral.accountLabel}</td>
                          <td className="py-3 px-1 text-muted-foreground">{new Date(referral.joinedAt).toLocaleDateString()}</td>
                          <td className="py-3 px-1"><span className="text-[10px] font-mono uppercase tracking-widest text-gold"><Radio className="inline size-3 mr-1" />Referred</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </TacticalPanel>
            <p className="mt-4 text-xs text-muted-foreground">Referral records and commission totals are read from your authenticated account. Per-referral commission attribution is not shown because the current schema does not expose a verified referral-to-commission link.</p>
          </>
        ) : !error ? <RouteSkeleton rows={3} /> : null}
      </div>
    </>
  );
}
