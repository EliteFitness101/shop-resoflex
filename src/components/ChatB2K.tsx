import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { MessageCircle, X, Sparkles, PackageSearch, Briefcase, ArrowRight, Target } from "lucide-react";
import type { Intent } from "@/lib/sovereign-catalog";

type Path = "menu" | "drops" | "track" | "bulk" | "intent";
type Commitment = "test" | "serious" | "elite";
type Pick = { intent: Intent; commitment: Commitment };
type CanonicalRecommendation = {
  sku: string;
  handle?: string | null;
  name?: string | null;
  title?: string | null;
  product_type?: string | null;
  variant_price?: number | null;
  price_ngn?: number | null;
};

const CATALOG_BASE = "https://vbqjvmnhdtdhmeeudqnn.supabase.co/functions/v1/catalog-public";
const INTENT_OPTIONS: { intent: Intent; label: string; query: string }[] = [
  { intent: "fat-loss", label: "Cut fat", query: "fat loss weight management" },
  { intent: "glute", label: "Grow glutes", query: "glute growth lower body training" },
  { intent: "muscle", label: "Build muscle", query: "muscle building strength training" },
  { intent: "wellness", label: "Restore wellness", query: "wellness recovery" },
  { intent: "meal", label: "Fix my meals", query: "nutrition meal plan" },
  { intent: "elite", label: "Elite concierge", query: "premium fitness coaching" },
];

export function ChatB2K() {
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState<Path>("menu");
  const [pick, setPick] = useState<Pick | null>(null);
  const [recommendation, setRecommendation] = useState<CanonicalRecommendation | null>(null);
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);

  const resolveIntent = async (nextPick: Pick) => {
    setPick(nextPick);
    setRecommendation(null);
    setResolveError(null);
    setResolving(true);
    try {
      const option = INTENT_OPTIONS.find((item) => item.intent === nextPick.intent);
      if (!option) throw new Error("This intent is not supported.");
      const response = await fetch(
        `${CATALOG_BASE}/recommendations?intent=${encodeURIComponent(option.query)}&limit=8`,
        { headers: { accept: "application/json" }, cache: "no-store" },
      );
      if (!response.ok) throw new Error(`Catalog recommendation lookup failed (${response.status}).`);
      const payload = await response.json();
      const products = (Array.isArray(payload?.data) ? payload.data : []) as CanonicalRecommendation[];
      const budget = nextPick.commitment === "elite" ? 200_000 : nextPick.commitment === "serious" ? 40_000 : 15_000;
      const valid = products.filter((product) => {
        const price = product.variant_price ?? product.price_ngn;
        return Boolean(product.sku && (product.handle || product.sku) && typeof price === "number" && Number.isFinite(price) && price > 0 && price <= budget);
      });
      setRecommendation(valid[0] ?? null);
    } catch (cause) {
      setResolveError(cause instanceof Error ? cause.message : "Unable to verify a matching catalog product.");
    } finally {
      setResolving(false);
    }
  };

  const resetIntent = () => {
    setPick(null);
    setRecommendation(null);
    setResolveError(null);
    setResolving(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => { setOpen((o) => !o); setPath("menu"); }}
        aria-label={open ? "Close ChatB2K" : "Open ChatB2K"}
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] right-4 md:bottom-6 md:right-6 z-50 size-14 rounded-full shadow-gold flex items-center justify-center transition-transform hover:scale-105 active:scale-95"
        style={{ background: "linear-gradient(135deg, #10b981 0%, #E0A96D 100%)" }}
      >
        {open ? <X className="size-6 text-background" /> : <MessageCircle className="size-6 text-background" />}
        {!open && <span className="absolute -top-1 -right-1 size-3 rounded-full bg-emerald-400 ring-2 ring-background animate-pulse" />}
      </button>

      {open && (
        <div role="dialog" aria-label="ChatB2K assistant" className="fixed bottom-[calc(env(safe-area-inset-bottom)+9.5rem)] right-4 md:bottom-24 md:right-6 z-50 w-[88vw] max-w-sm rounded-xl glass-panel shadow-panel overflow-hidden">
          <header className="px-4 py-3 flex items-center gap-3 border-b border-gold/10" style={{ background: "linear-gradient(135deg, oklch(0.18 0.05 155 / 0.8), oklch(0.16 0.01 80 / 0.8))" }}>
            <div className="size-9 rounded-full flex items-center justify-center" style={{ background: "linear-gradient(135deg, #10b981, #E0A96D)" }}><Sparkles className="size-4 text-background" /></div>
            <div className="flex-1">
              <div className="font-display font-semibold text-sm">ChatB2K</div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" /> CATALOG CONNECTED</div>
            </div>
          </header>

          <div className="p-4 max-h-[60vh] overflow-y-auto text-sm">
            {path === "menu" && (
              <>
                <p className="text-muted-foreground mb-3">Welcome. Choose what you want to work on.</p>
                <div className="space-y-2">
                  <PathButton onClick={() => { resetIntent(); setPath("intent"); }} icon={<Target className="size-4" />} label="Match me to a protocol" sub="Recommendations verified against published catalog" />
                  <PathButton onClick={() => setPath("drops")} icon={<Sparkles className="size-4" />} label="New arrivals" sub="Browse current catalog" />
                  <PathButton onClick={() => setPath("track")} icon={<PackageSearch className="size-4" />} label="Track my order" sub="Open your account dashboard" />
                  <PathButton onClick={() => setPath("bulk")} icon={<Briefcase className="size-4" />} label="Corporate and bulk orders" sub="Browse products and contact concierge" />
                </div>
              </>
            )}

            {path === "drops" && <PanelBody back={() => setPath("menu")} title="Current catalog"><p className="text-muted-foreground mb-3">Browse products currently published in the ResoFlex catalog.</p><Link to="/shop" onClick={() => setOpen(false)}><CTA>Browse the catalog</CTA></Link></PanelBody>}
            {path === "track" && <PanelBody back={() => setPath("menu")} title="Track your order"><p className="text-muted-foreground mb-3">Sign in to review your account and available order information.</p><Link to="/wallet" onClick={() => setOpen(false)}><CTA>Open my dashboard</CTA></Link></PanelBody>}
            {path === "bulk" && <PanelBody back={() => setPath("menu")} title="Corporate and bulk orders"><p className="text-muted-foreground mb-3">Review published products and confirm current bulk pricing with the ResoFit team.</p><Link to="/shop" onClick={() => setOpen(false)}><CTA>Browse products</CTA></Link></PanelBody>}

            {path === "intent" && (
              <PanelBody back={() => { setPath("menu"); resetIntent(); }} title="Intent match">
                {!pick ? (
                  <>
                    <p className="text-muted-foreground text-xs mb-3">What are you optimizing for?</p>
                    <div className="grid grid-cols-2 gap-2 mb-4">
                      {INTENT_OPTIONS.map((option) => <button key={option.intent} type="button" onClick={() => void resolveIntent({ intent: option.intent, commitment: "serious" })} className="text-left rounded border border-gold/20 hover:border-gold/50 bg-background/40 px-2.5 py-2 text-xs transition">{option.label}</button>)}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">// PUBLISHED CATALOG MATCH</div>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Budget</span>
                      {(["test", "serious", "elite"] as const).map((commitment) => <button key={commitment} onClick={() => void resolveIntent({ ...pick, commitment })} className={`px-2 py-0.5 text-[10px] font-mono rounded border transition ${pick.commitment === commitment ? "bg-gold border-gold text-black font-bold" : "border-gold/20 text-muted-foreground"}`}>{commitment}</button>)}
                    </div>
                    {resolving && <p role="status" className="mt-3 text-xs text-muted-foreground">Checking current published products…</p>}
                    {resolveError && <p role="alert" className="mt-3 text-xs text-amber-300">{resolveError}</p>}
                    {!resolving && !resolveError && recommendation && (
                      <>
                        <div className="font-display font-semibold mt-3">{recommendation.name ?? recommendation.title ?? recommendation.sku}</div>
                        <div className="text-xs text-muted-foreground">{recommendation.product_type ?? "Published catalog product"}</div>
                        <div className="text-gold font-display font-bold text-lg mt-1">₦{Number(recommendation.variant_price ?? recommendation.price_ngn).toLocaleString()}</div>
                        <Link to="/products/$slug" params={{ slug: recommendation.handle ?? recommendation.sku }} onClick={() => setOpen(false)} className="block mt-4"><CTA>View verified product</CTA></Link>
                      </>
                    )}
                    {!resolving && !resolveError && !recommendation && <p className="mt-3 text-xs text-muted-foreground">No published product matched this intent within the selected budget. Browse the catalog instead.</p>}
                    <Link to="/shop" onClick={() => setOpen(false)} className="block mt-3"><CTA>Browse all products</CTA></Link>
                    <button type="button" onClick={resetIntent} className="mt-2 w-full text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-gold">← Choose another goal</button>
                  </>
                )}
              </PanelBody>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function PathButton({ onClick, icon, label, sub }: { onClick: () => void; icon: React.ReactNode; label: string; sub: string }) {
  return <button type="button" onClick={onClick} className="w-full text-left rounded-lg border border-gold/15 hover:border-gold/40 bg-background/40 px-3 py-2.5 transition flex items-center gap-3">
    <span className="size-8 rounded-md bg-gold/10 text-gold flex items-center justify-center">{icon}</span>
    <span className="flex-1"><span className="block font-medium">{label}</span><span className="block text-[11px] text-muted-foreground">{sub}</span></span>
    <ArrowRight className="size-4 text-gold/60" />
  </button>;
}

function PanelBody({ back, title, children }: { back: () => void; title: string; children: React.ReactNode }) {
  return <div><button type="button" onClick={back} className="text-[10px] font-mono uppercase tracking-widest text-gold mb-2">← back</button><div className="font-display font-semibold mb-2">{title}</div>{children}</div>;
}

function CTA({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex w-full justify-center items-center gap-2 rounded-md px-4 py-2.5 font-mono uppercase tracking-widest text-xs text-background" style={{ background: "linear-gradient(135deg, #10b981 0%, #E0A96D 100%)" }}>{children}<ArrowRight className="size-3.5" /></span>;
}
