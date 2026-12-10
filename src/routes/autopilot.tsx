import { createFileRoute } from "@tanstack/react-router";
import { TacticalPanel } from "@/components/TacticalPanel";
import { AlertTriangle, Bot, ClipboardList, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/autopilot")({
  component: Autopilot,
  head: () => ({
    meta: [
      { title: "Autopilot — ResoFlex OS™" },
      { name: "description", content: "Autopilot capability status and integration readiness." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});

function Autopilot() {
  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10 space-y-6">
      <header>
        <div className="text-telemetry">// AUTOMATION CAPABILITY STATUS</div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold mt-2">Autopilot</h1>
        <p className="text-sm text-muted-foreground mt-3 max-w-2xl">
          This workspace presents Autopilot capabilities, connected data sources and execution receipts. Live actions are initiated only through their configured, authorized workflows.
        </p>
      </header>

      <TacticalPanel label="AUTOPILOT WORKSPACE" status="OVERVIEW">
        <div className="flex items-start gap-3">
          <AlertTriangle className="size-5 text-gold mt-0.5 shrink-0" />
          <div>
            <div className="font-display font-semibold">Automation execution overview</div>
            <p className="text-sm text-muted-foreground mt-1">
              Execution receipts, analytics inputs and authorized actions are surfaced by their respective connected workflows. This overview does not initiate business actions.
            </p>
          </div>
        </div>
      </TacticalPanel>

      <div className="grid sm:grid-cols-2 gap-4">
        <TacticalPanel label="LIVE BUSINESS METRICS">
          <div className="flex items-start gap-3">
            <ShieldCheck className="size-5 text-muted-foreground mt-0.5" />
            <div>
              <div className="font-medium">Analytics source</div>
              <p className="text-xs text-muted-foreground mt-1">Conversion, ROAS and revenue figures appear when returned by the connected analytics source.</p>
            </div>
          </div>
        </TacticalPanel>
        <TacticalPanel label="AUTOMATION SWARMS">
          <div className="flex items-start gap-3">
            <Bot className="size-5 text-muted-foreground mt-0.5" />
            <div>
              <div className="font-medium">Execution receipts</div>
              <p className="text-xs text-muted-foreground mt-1">Runtime activity is represented by recorded execution receipts from the orchestration layer.</p>
            </div>
          </div>
        </TacticalPanel>
        <TacticalPanel label="RECOMMENDATIONS">
          <div className="flex items-start gap-3">
            <ClipboardList className="size-5 text-muted-foreground mt-0.5" />
            <div>
              <div className="font-medium">Recommendation feed</div>
              <p className="text-xs text-muted-foreground mt-1">Recommendations and measured business impact are displayed from source-backed analytics and execution records.</p>
            </div>
          </div>
        </TacticalPanel>
        <TacticalPanel label="NEXT INTEGRATION GATE">
          <div className="text-sm text-muted-foreground">
            Connected analytics, recommendation and action workflows are managed through the existing authenticated orchestration and audit controls.
          </div>
        </TacticalPanel>
      </div>
    </div>
  );
}
