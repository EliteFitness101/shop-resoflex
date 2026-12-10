import { createFileRoute, Link } from "@tanstack/react-router";
import { listProducts, type DbProduct } from "@/lib/products.functions";
import { TacticalPanel } from "@/components/TacticalPanel";
import { GoldButton } from "@/components/GoldButton";
import { ArrowRight, Crown } from "lucide-react";

const CATEGORY_ORDER = ["gear", "program", "digital", "supplement", "other"] as const;
const CATEGORY_LABEL: Record<(typeof CATEGORY_ORDER)[number], string> = {
  gear: "Equipment & Apparel",
  program: "Programs & Bundles",
  digital: "Digital Products",
  supplement: "Nutrition & Recovery",
  other: "Other Published Products",
};

export const Route = createFileRoute("/tiers")({
  loader: async () => {
    try {
      const result = await listProducts();
      return { products: result.products, catalogError: null as string | null };
    } catch {
      return { products: [] as DbProduct[], catalogError: "The canonical production catalog is unavailable. No sample or invented tier products are being displayed." };
    }
  },
  component: CatalogPage,
  head: () => ({
    meta: [
      { title: "ResoFlex Catalog — Canonical Production Products" },
      { name: "description", content: "Published ResoFlex products grouped by their canonical catalog category." },
      { property: "og:title", content: "ResoFlex Canonical Catalog" },
      { property: "og:description", content: "Published product identity, category and pricing from the canonical catalog." },
      { property: "og:url", content: "https://store.resofit.fit/tiers" },
      { name: "robots", content: "index,follow" },
    ],
    links: [{ rel: "canonical", href: "https://store.resofit.fit/tiers" }],
  }),
});

function CatalogProduct({ product }: { product: DbProduct }) {
  const description = (product.description ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return (
    <div className="glass-panel rounded-lg p-5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-telemetry">{product.tagline ?? "CANONICAL PRODUCT"}</div>
          <h3 className="font-display font-semibold text-lg mt-1">{product.name}</h3>
        </div>
        {product.badge && <span className="text-[9px] font-mono uppercase tracking-widest text-gold border border-gold/40 px-2 py-1 rounded">{product.badge}</span>}
      </div>
      {description && <p className="text-sm text-muted-foreground/90 leading-relaxed line-clamp-3">{description}</p>}
      <div className="flex items-center justify-between gap-3 mt-auto pt-2">
        <div className="font-display text-xl font-bold text-gold">{product.price_ngn === 0 ? "FREE" : product.price_ngn > 0 ? `₦${product.price_ngn.toLocaleString()}` : "Price unavailable"}</div>
        <Link to="/products/$slug" params={{ slug: product.slug }}>
          <GoldButton size="sm">View product <ArrowRight className="size-3.5" /></GoldButton>
        </Link>
      </div>
    </div>
  );
}

function CatalogPage() {
  const { products, catalogError } = Route.useLoaderData();
  const byCategory = (category: string) => products.filter((product) => product.category === category);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12">
      <div className="text-center max-w-2xl mx-auto">
        <Crown className="size-8 mx-auto text-gold" />
        <div className="text-telemetry mt-3">// RESOFLEX™ CANONICAL CATALOG</div>
        <h1 className="font-display text-4xl sm:text-5xl font-bold mt-2">Published products. <span className="text-gold">One source.</span></h1>
        <p className="mt-3 text-muted-foreground">This page displays published products returned by the canonical catalog. It does not assign products to commercial tiers when that mapping is not present in the source data.</p>
      </div>

      {catalogError ? (
        <div role="alert" className="mt-10 rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-muted-foreground">{catalogError}</div>
      ) : (
        <>
          <div className="mt-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {CATEGORY_ORDER.map((category) => (
              <TacticalPanel key={category} label={CATEGORY_LABEL[category].toUpperCase()}>
                <div className="font-display text-2xl font-bold text-gold">{byCategory(category).length}</div>
                <div className="text-xs text-muted-foreground mt-1">published products</div>
              </TacticalPanel>
            ))}
          </div>

          {products.length === 0 ? (
            <div className="mt-10 rounded-xl border border-gold/20 p-6 text-sm text-muted-foreground">The canonical catalog returned no published products.</div>
          ) : (
            <div className="mt-10 space-y-10">
              {CATEGORY_ORDER.map((category) => {
                const items = byCategory(category);
                if (items.length === 0) return null;
                return (
                  <section key={category}>
                    <div className="flex items-baseline justify-between mb-4">
                      <div><div className="text-telemetry">// CANONICAL CATEGORY</div><h2 className="font-display text-2xl font-bold mt-1">{CATEGORY_LABEL[category]}</h2></div>
                      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">{items.length} products</div>
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{items.map((product) => <CatalogProduct key={product.id} product={product} />)}</div>
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      <div className="mt-16 text-center text-[10px] font-mono uppercase tracking-widest text-muted-foreground">// Canonical catalog records · {products.length} published products</div>
    </div>
  );
}
