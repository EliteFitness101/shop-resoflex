import { GoldButton } from "@/components/GoldButton";
import { ArrowDown } from "lucide-react";

interface RouteHeroProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  image: string;
}

const DECORATIVE_CHANNELS = [72, 48, 84, 56, 66, 39];

export function RouteHero({ eyebrow, title, subtitle, ctaLabel, ctaHref, image }: RouteHeroProps) {
  return (
    <section className="relative isolate overflow-hidden border-y border-gold/15 bg-[#060607]">
      <div
        className="absolute inset-0 bg-cover bg-center opacity-50"
        style={{ backgroundImage: `url(${image})` }}
        aria-hidden
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#060607] via-[#060607]/85 to-[#060607]/30" aria-hidden />
      <div className="absolute inset-0 telemetry-grid opacity-20 mix-blend-overlay" aria-hidden />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-10 sm:py-16 lg:py-20 grid lg:grid-cols-[1.1fr_0.9fr] gap-6 lg:gap-8 items-center">
        <div>
          <div className="text-telemetry mb-2 sm:mb-3">// {eyebrow}</div>
          <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.05]">
            {title}
          </h1>
          <p className="mt-3 sm:mt-5 text-sm sm:text-lg text-muted-foreground max-w-xl leading-relaxed">{subtitle}</p>
          <div className="mt-5 sm:mt-7 flex flex-wrap items-center gap-3">
            <a href={ctaHref} className="inline-block">
              <GoldButton size="lg" className="!rounded-none font-mono tracking-widest text-xs uppercase min-h-12 px-5">
                {ctaLabel} <ArrowDown className="size-4 -rotate-45" />
              </GoldButton>
            </a>
            <span className="text-[10px] font-mono uppercase tracking-widest text-gold/60">PAGE OVERVIEW</span>
          </div>
        </div>

        <div className="hidden lg:block">
          <div className="relative bg-[#121215]/80 backdrop-blur-md border border-gold/20 p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]">
            <div className="absolute -top-px left-0 h-px w-24 bg-gold" />
            <div className="absolute -bottom-px right-0 h-px w-24 bg-gold" />
            <div className="text-telemetry mb-4">DECORATIVE SIGNAL · NOT LIVE TELEMETRY</div>
            <div className="grid grid-cols-2 gap-3">
              {DECORATIVE_CHANNELS.map((width, i) => (
                <div key={i} className="border border-gold/10 bg-black/30 p-3">
                  <div className="text-gold/60 uppercase tracking-widest text-[9px]">VISUAL CHANNEL {String(i + 1).padStart(2, "0")}</div>
                  <div className="h-1.5 mt-3 rounded-full bg-gold/10 overflow-hidden">
                    <div className="h-full rounded-full bg-gold/70" style={{ width: `${width}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
