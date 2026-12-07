import { useEffect, useState } from "react";
import { TacticalPanel } from "@/components/TacticalPanel";
import {
  getAffiliateAdminState,
  reviewAffiliateApplication,
  reviewAffiliateCommission,
  reviewAffiliatePayout,
  recordAffiliatePayoutPaid,
  resolveAffiliateRecovery,
} from "@/lib/affiliate-admin.functions";
import { toast } from "sonner";
import { Loader2, RefreshCw, ShieldCheck } from "lucide-react";

type State = Awaited<ReturnType<typeof getAffiliateAdminState>>;

export function AffiliateAdminTab() {
  const [state, setState] = useState<State | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [references, setReferences] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  const reload = async () => {
    setLoading(true);
    try {
      setState(await getAffiliateAdminState());
    } catch (error) {
      setState(null);
      toast.error(error instanceof Error ? error.message : "Unable to load affiliate review queues");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void reload(); }, []);

  const run = async (key: string, action: () => Promise<unknown>, success: string) => {
    setBusy(key);
    try {
      await action();
      toast.success(success);
      await reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Affiliate action failed");
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <div className="p-8 text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="size-4 animate-spin" />Loading affiliate ledgers…</div>;
  if (!state) return <div className="p-8 text-sm text-muted-foreground">Affiliate review data unavailable. Use refresh to retry.</div>;

  const pendingApplications = state.applications.filter((item) => item.status === "pending");
  const reviewableCommissions = state.commissions.filter((item) => ["pending", "partially_reversed"].includes(item.status));
  const recoveryCommissions = state.commissions.filter((item) => item.status === "recovery_required");
  const reviewablePayouts = state.payouts.filter((item) => ["requested", "on_hold"].includes(item.status));
  const approvedPayouts = state.payouts.filter((item) => item.status === "approved");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div><div className="text-telemetry">CONTROLLED REVIEW QUEUES</div><p className="text-sm text-muted-foreground mt-1">Approval actions are role-gated in the database. Paid status requires a manually verified provider reference.</p></div>
        <button onClick={() => void reload()} className="inline-flex items-center gap-2 border border-gold/30 px-3 py-2 text-xs text-gold"><RefreshCw className="size-3.5" />Refresh</button>
      </div>

      <TacticalPanel label="AFFILIATE APPLICATIONS" status={`${pendingApplications.length} PENDING`}>
        {state.applications.length ? <ul className="divide-y divide-gold/10">
          {state.applications.map((item) => <li key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0"><div className="font-mono text-xs">{item.user_id}</div><div className="text-telemetry mt-1">{item.status} · {new Date(item.created_at).toLocaleString()}</div>
              {item.application_note && <p className="text-xs text-muted-foreground mt-1">{item.application_note}</p>}
              {item.review_note && <p className="text-xs text-muted-foreground mt-1">Review: {item.review_note}</p>}
            </div>
            {item.status === "pending" && <div className="flex flex-wrap gap-2">
              <button disabled={busy===item.id} onClick={() => void run(item.id,()=>reviewAffiliateApplication({data:{userId:item.user_id,decision:"approved"}}),"Affiliate approved")} className="border border-emerald-500/40 px-3 py-1.5 text-xs text-emerald-300 disabled:opacity-40">Approve</button>
              <button disabled={busy===item.id} onClick={() => void run(item.id,()=>reviewAffiliateApplication({data:{userId:item.user_id,decision:"rejected"}}),"Application rejected")} className="border border-red-500/40 px-3 py-1.5 text-xs text-red-300 disabled:opacity-40">Reject</button>
            </div>}
          </li>)}
        </ul> : <p className="text-sm text-muted-foreground py-3">No affiliate applications are recorded.</p>}
      </TacticalPanel>

      <TacticalPanel label="COMMISSION REVIEW" status={`${reviewableCommissions.length} PENDING`}>
        {reviewableCommissions.length ? <ul className="divide-y divide-gold/10">
          {reviewableCommissions.map((item) => <li key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div><div className="font-mono text-xs">{item.product_sku ?? item.payment_id.slice(0,8)} · {item.status}</div><div className="text-telemetry mt-1">Affiliate {item.referrer_id.slice(0,8)}… · referred {item.referred_id.slice(0,8)}…</div>
              <div className="text-sm text-gold mt-1">₦{Math.max(0,Number(item.commission_ngn)-Number(item.reversed_commission_ngn??0)).toLocaleString()} net</div>
            </div>
            <div className="flex gap-2">
              <button disabled={busy===item.id} onClick={() => void run(item.id,()=>reviewAffiliateCommission({data:{attributionId:item.id,decision:"approved"}}),"Commission approved")} className="border border-emerald-500/40 px-3 py-1.5 text-xs text-emerald-300 disabled:opacity-40">Approve</button>
              <button disabled={busy===item.id} onClick={() => void run(item.id,()=>reviewAffiliateCommission({data:{attributionId:item.id,decision:"rejected"}}),"Commission rejected")} className="border border-red-500/40 px-3 py-1.5 text-xs text-red-300 disabled:opacity-40">Reject</button>
            </div>
          </li>)}
        </ul> : <p className="text-sm text-muted-foreground py-3">No commissions are awaiting review.</p>}
      </TacticalPanel>

      <TacticalPanel label="PAYOUT REQUESTS" status={`${reviewablePayouts.length} NEED REVIEW`}>
        {state.payouts.length ? <ul className="divide-y divide-gold/10">
          {state.payouts.map((item) => <li key={item.id} className="py-3 flex flex-col gap-3">
            <div className="flex flex-wrap justify-between gap-2"><div><div className="font-mono text-xs">Request {item.id.slice(0,8)}… · {item.status}</div><div className="text-telemetry mt-1">Affiliate {item.user_id.slice(0,8)}… · {new Date(item.requested_at).toLocaleString()}</div></div><div className="font-mono text-gold">₦{Number(item.amount_ngn).toLocaleString()}</div></div>
            {item.status === "on_hold" && <p className="text-xs text-amber-300">Refund/dispute hold: this payout cannot be approved. Review the linked event, then reject/release this request; the affiliate may submit a new request only after the commission ledger is eligible.</p>}
            {["requested","on_hold"].includes(item.status) && <div className="flex flex-wrap gap-2">
              {item.status === "requested" && <button disabled={busy===item.id} onClick={() => void run(item.id,()=>reviewAffiliatePayout({data:{requestId:item.id,decision:"approved",note:notes[item.id]}}),"Payout request approved for manual processing")} className="border border-emerald-500/40 px-3 py-1.5 text-xs text-emerald-300 disabled:opacity-40">Approve for manual processing</button>}
              <button disabled={busy===item.id} onClick={() => void run(item.id,()=>reviewAffiliatePayout({data:{requestId:item.id,decision:"rejected",note:notes[item.id]}}),"Payout request rejected")} className="border border-red-500/40 px-3 py-1.5 text-xs text-red-300 disabled:opacity-40">Reject / release hold</button>
            </div>}
            {item.status === "approved" && <div className="flex flex-col sm:flex-row gap-2">
              <input value={references[item.id]??""} onChange={(e)=>setReferences((old)=>({...old,[item.id]:e.target.value}))} placeholder="Verified external provider reference" className="min-w-0 flex-1 bg-background/60 border border-gold/20 rounded px-3 py-2 text-xs" />
              <button disabled={busy===item.id||!references[item.id]?.trim()} onClick={() => void run(item.id,()=>recordAffiliatePayoutPaid({data:{requestId:item.id,providerReference:references[item.id].trim(),note:"Manual transfer externally confirmed by administrator"}}),"Payout marked paid with provider reference")} className="border border-gold/40 px-3 py-2 text-xs text-gold disabled:opacity-40">Record manually paid</button>
            </div>}
            {item.provider_reference && <div className="text-xs text-muted-foreground">Provider reference: {item.provider_reference}</div>}
            {item.review_note && <div className="text-xs text-muted-foreground">Review note: {item.review_note}</div>}
            {["requested","on_hold"].includes(item.status) && <input value={notes[item.id]??""} onChange={(e)=>setNotes((old)=>({...old,[item.id]:e.target.value}))} placeholder="Optional review note" className="bg-background/60 border border-gold/20 rounded px-3 py-2 text-xs" />}
          </li>)}
        </ul> : <p className="text-sm text-muted-foreground py-3">No payout requests are recorded.</p>}
        {approvedPayouts.length>0 && <p className="mt-3 text-xs text-muted-foreground">Approved requests remain unpaid until a real external transfer is completed and its provider reference is entered here. This screen does not initiate transfers.</p>}
      </TacticalPanel>

      <TacticalPanel label="REFUND / DISPUTE RECOVERY" status={`${recoveryCommissions.length} ON HOLD`}>
        {recoveryCommissions.length ? <ul className="divide-y divide-gold/10">
          {recoveryCommissions.map((item) => <li key={item.id} className="py-3 space-y-2">
            <div className="font-mono text-xs">{item.product_sku ?? item.payment_id.slice(0,8)} · affiliate {item.referrer_id.slice(0,8)}…</div>
            <div className="text-sm text-amber-300">Reversed ₦{Number(item.reversed_commission_ngn??0).toLocaleString()} · recovery required</div>
            <input value={notes[item.id]??""} onChange={(e)=>setNotes((old)=>({...old,[item.id]:e.target.value}))} placeholder="Required audit note: repayment confirmed or balance waived" className="w-full bg-background/60 border border-gold/20 rounded px-3 py-2 text-xs" />
            <div className="flex flex-wrap gap-2">
              <button disabled={busy===item.id||!notes[item.id]?.trim()} onClick={() => void run(item.id,()=>resolveAffiliateRecovery({data:{attributionId:item.id,resolution:"recovered",note:notes[item.id].trim()}}),"Recovery marked resolved")} className="border border-emerald-500/40 px-3 py-1.5 text-xs text-emerald-300 disabled:opacity-40">Confirm recovered</button>
              <button disabled={busy===item.id||!notes[item.id]?.trim()} onClick={() => void run(item.id,()=>resolveAffiliateRecovery({data:{attributionId:item.id,resolution:"waived",note:notes[item.id].trim()}}),"Recovery waived with audit note")} className="border border-amber-500/40 px-3 py-1.5 text-xs text-amber-200 disabled:opacity-40">Waive with audit note</button>
            </div>
          </li>)}
        </ul> : <p className="text-sm text-muted-foreground py-3">No affiliate recovery holds are active.</p>}
      </TacticalPanel>
      <p className="text-xs text-muted-foreground flex items-start gap-2"><ShieldCheck className="size-4 shrink-0" />Every approval is checked again by database role gates. No action on this screen creates a Paystack transfer or moves customer funds.</p>
    </div>
  );
}
