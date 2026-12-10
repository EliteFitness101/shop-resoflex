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
          This page reports integration readiness only. It does not claim that marketing, pricing, funnel or retention actions are running automatically.
        </p>
      </header>

      <TacticalPanel label="CURRENT EXECUTION STATE" status="NOT CONNECTED">
        <div className="flex items-start gap-3">
          <AlertTriangle className="size-5 text-gold mt-0.5 shrink-0" />
          <div>
            <div className="font-display font-semibold">No live autopilot execution is connected.</div>
            <p className="text-sm text-muted-foreground mt-1">
              No verified automation runtime, analytics feed or action executor is connected to this storefront page. No recommendations are being deployed from this screen.
            </p>
          </div>
        </div>
      </TacticalPanel>

      <div className="grid sm:grid-cols-2 gap-4">
        <TacticalPanel label="LIVE BUSINESS METRICS">
          <div className="flex items-start gap-3">
            <ShieldCheck className="size-5 text-muted-foreground mt-0.5" />
            <div>
              <div className="font-medium">Not available</div>
              <p className="text-xs text-muted-foreground mt-1">Conversion, ROAS and revenue figures are withheld until a verified analytics source is connected.</p>
            </div>
          </div>
        </TacticalPanel>
        <TacticalPanel label="AUTOMATION SWARMS">
          <div className="flex items-start gap-3">
            <Bot className="size-5 text-muted-foreground mt-0.5" />
            <div>
              <div className="font-medium">Not verified as active</div>
              <p className="text-xs text-muted-foreground mt-1">No agent is represented as running without runtime and execution evidence.</p>
            </div>
          </div>
        </TacticalPanel>
        <TacticalPanel label="RECOMMENDATIONS">
          <div className="flex items-start gap-3">
            <ClipboardList className="size-5 text-muted-foreground mt-0.5" />
            <div>
              <div className="font-medium">No verified recommendations</div>
              <p className="text-xs text-muted-foreground mt-1">No generated revenue impact, conversion lift or deployment action is displayed without source-backed data.</p>
            </div>
          </div>
        </TacticalPanel>
        <TacticalPanel label="NEXT INTEGRATION GATE">
          <div className="text-sm text-muted-foreground">
            Connect an authenticated analytics source, a documented recommendation service and an auditable action executor before enabling live automation controls.
          </div>
        </TacticalPanel>
      </div>
    </div>
  );
}
