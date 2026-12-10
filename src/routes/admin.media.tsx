import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Lock, Images, FileSpreadsheet, History } from "lucide-react";
import { TacticalPanel } from "@/components/TacticalPanel";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { checkIsAdmin } from "@/lib/admin.functions";

export const Route = createFileRoute("/admin/media")({
  component: AdminMedia,
  head: () => ({
    meta: [
      { title: "Media & Catalog Import — ResoFlex OS™" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});

type Tab = "import" | "assets" | "audit";

function AdminMedia() {
  const { user, loading } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>("assets");

  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;
    checkIsAdmin()
      .then((result) => { if (!cancelled) setIsAdmin(result.isAdmin); })
      .catch(() => { if (!cancelled) setIsAdmin(false); });
    return () => { cancelled = true; };
  }, [loading, user?.id]);

  if (loading) return <div className="p-10 text-center text-muted-foreground">Authenticating…</div>;
  if (!user) {
    return (
      <div className="p-10 max-w-md mx-auto text-center">
        <Lock className="size-10 mx-auto text-gold" />
        <p className="mt-4">Sign in required.</p>
        <Link to="/login" className="text-gold font-mono text-xs uppercase tracking-widest">→ Login</Link>
      </div>
    );
  }
  if (isAdmin === false) return <div className="p-10 text-center text-destructive">Forbidden · catalog administrator role required.</div>;
  if (isAdmin === null) return <div className="p-10 text-center text-muted-foreground">Verifying clearance…</div>;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10">
      <div className="flex items-center gap-2 text-telemetry mb-2">
        <Lock className="size-3.5" /> MEDIA & CATALOG PIPELINE
      </div>
      <h1 className="font-display text-4xl font-bold">Asset Command</h1>
      <Link to="/admin" className="text-gold font-mono text-xs uppercase tracking-widest">← Command Console</Link>

      <div className="flex gap-2 mt-6 flex-wrap">
        {([
          ["assets", "Assets", Images],
          ["import", "CSV Import", FileSpreadsheet],
          ["audit", "Audit Log", History],
        ] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 font-mono text-xs uppercase tracking-widest border ${
              tab === id ? "border-gold/60 text-gold bg-gold/10" : "border-border text-muted-foreground"
            }`}
          >
            <Icon className="size-3.5" /> {label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "assets" && <AssetsPanel />}
        {tab === "import" && <ImportPanel />}
        {tab === "audit" && <AuditPanel />}
      </div>
    </div>
  );
}

function AssetsPanel() {
  const [assets, setAssets] = useState<any[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setBusy(true);
      const { data, error: queryError } = await supabase
        .from("resofit_catalog_assets")
        .select("id,sku,handle,filename,canonical_url,role,image_position,alt_text,format,web_ready")
        .order("sku", { ascending: true })
        .order("image_position", { ascending: true })
        .limit(100);
      if (cancelled) return;
      setAssets(data ?? []);
      setError(queryError ? "The canonical asset registry could not be read." : null);
      setBusy(false);
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <TacticalPanel className="p-5">
      <h2 className="font-display text-xl font-semibold">Canonical asset registry</h2>
      <p className="text-sm text-muted-foreground mt-1">
        Read-only view of registered ResoFit catalog assets. Upload and mutation controls remain disabled until the canonical asset-write contract is verified.
      </p>
      {busy ? (
        <p className="mt-5 text-sm text-muted-foreground">Loading canonical assets…</p>
      ) : error ? (
        <p role="alert" className="mt-5 text-sm text-destructive">{error}</p>
      ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {assets.map((asset) => (
            <div key={asset.id} className="glass-panel rounded-md p-3 min-w-0">
              {asset.canonical_url ? (
                <img
                  src={asset.canonical_url}
                  alt={asset.alt_text ?? asset.filename}
                  loading="lazy"
                  decoding="async"
                  className="w-full aspect-[4/3] object-cover rounded"
                />
              ) : (
                <div className="w-full aspect-[4/3] rounded bg-background/50 grid place-items-center text-telemetry">NO PUBLIC URL</div>
              )}
              <div className="text-telemetry mt-2">{asset.sku} · {asset.role}</div>
              <div className="text-xs text-muted-foreground truncate">{asset.filename}</div>
              <div className="text-[10px] text-muted-foreground mt-1">
                {asset.format ?? "Format unreported"} · {asset.web_ready ? "WEB READY" : "NOT WEB READY"}
              </div>
            </div>
          ))}
          {assets.length === 0 && <p className="text-sm text-muted-foreground">No canonical asset records are available.</p>}
        </div>
      )}
    </TacticalPanel>
  );
}

function ImportPanel() {
  return (
    <TacticalPanel className="p-5">
      <h2 className="font-display text-xl font-semibold">Catalog import paused</h2>
      <p className="text-sm text-muted-foreground mt-2">
        The current importer targets legacy tables and columns that are absent from the live production schema. CSV dry-run and write actions are disabled so an import cannot report success against an unverified persistence contract.
      </p>
      <p className="text-xs text-muted-foreground mt-3">
        Re-enable only after each import entity is mapped to the canonical catalog schema and its audit destination is verified.
      </p>
    </TacticalPanel>
  );
}

function AuditPanel() {
  return (
    <TacticalPanel className="p-5">
      <h2 className="font-display text-xl font-semibold">Catalog audit trail unavailable</h2>
      <p className="text-sm text-muted-foreground mt-2">
        The configured catalog_sync_audit relation is not present in the live production schema. No synthetic history is displayed and audit writes remain disabled.
      </p>
    </TacticalPanel>
  );
}
