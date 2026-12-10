import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { TacticalPanel } from "@/components/TacticalPanel";
import { GoldButton } from "@/components/GoldButton";
import { Bell, Globe, Moon, Shield, User } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/settings")({
  component: Settings,
  head: () => ({
    meta: [
      { title: "Settings — ResoFlex OS™" },
      { name: "description", content: "Authenticated account identity and session controls." },
      { name: "robots", content: "noindex" },
    ],
  }),
});

function Settings() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [profileName, setProfileName] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setProfileName(null);
      return;
    }
    setProfileLoading(true);
    void supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data, error: profileError }) => {
        if (cancelled) return;
        setProfileName(profileError ? null : data?.full_name ?? null);
        setProfileLoading(false);
      });
    return () => { cancelled = true; };
  }, [user?.id]);

  const signOut = async () => {
    setSigningOut(true);
    setError(null);
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) {
      setError("Sign out failed. Please retry.");
      setSigningOut(false);
      return;
    }
    await navigate({ to: "/login" });
  };

  if (loading) {
    return <div className="mx-auto max-w-3xl px-4 py-16 text-center text-muted-foreground">Loading authenticated account…</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="text-telemetry">// AUTHENTICATION REQUIRED</div>
        <h1 className="font-display text-3xl font-bold mt-2">Account settings</h1>
        <p className="text-sm text-muted-foreground mt-3">Sign in to view the identity associated with this session.</p>
        <Link to="/login" className="inline-block mt-6"><GoldButton>Sign in</GoldButton></Link>
      </div>
    );
  }

  const metadata = user.user_metadata ?? {};
  const fullName =
    profileName ??
    (typeof metadata.full_name === "string" ? metadata.full_name : null) ??
    (typeof metadata.name === "string" ? metadata.name : null) ??
    "Name not provided";
  const phone = user.phone || (typeof metadata.phone === "string" ? metadata.phone : null) || "Not provided";
  const location =
    (typeof metadata.location === "string" ? metadata.location : null) ??
    (typeof metadata.city === "string" ? metadata.city : null) ??
    "Not provided";
  const initials = fullName === "Name not provided"
    ? "—"
    : fullName.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10">
      <div className="text-telemetry mb-2">// PROFILE</div>
      <h1 className="font-display text-4xl font-bold">Account Settings</h1>

      <TacticalPanel label="AUTHENTICATED IDENTITY" className="mt-8">
        <div className="flex items-center gap-4">
          <div className="size-16 rounded-full bg-gradient-gold grid place-items-center font-display font-black text-2xl text-primary-foreground shadow-gold">{initials}</div>
          <div className="min-w-0">
            <div className="font-display font-semibold text-lg">{profileLoading ? "Loading profile…" : fullName}</div>
            <div className="text-telemetry mt-1">AUTHENTICATED ACCOUNT · {user.id.slice(0, 8).toUpperCase()}</div>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 mt-6">
          {[
            ["FULL NAME", profileLoading ? "Loading…" : fullName],
            ["EMAIL", user.email ?? "Not provided"],
            ["PHONE", phone],
            ["LOCATION", location],
          ].map(([label, value]) => (
            <div key={label} className="text-sm min-w-0">
              <div className="text-telemetry mb-1">{label}</div>
              <div className="font-mono break-words">{value}</div>
            </div>
          ))}
        </div>
      </TacticalPanel>

      <div className="grid sm:grid-cols-2 gap-3 mt-4">
        {[
          { Icon: Bell, label: "Notifications", body: "Notification preferences are not currently exposed in this console." },
          { Icon: Shield, label: "Security", body: "Authentication is managed by the account provider. Additional 2FA controls are not exposed here." },
          { Icon: Globe, label: "Region", body: location },
          { Icon: Moon, label: "Appearance", body: "Sovereign dark storefront theme." },
        ].map((item) => (
          <TacticalPanel key={item.label} label={item.label.toUpperCase()}>
            <div className="flex items-start gap-3">
              <item.Icon className="size-5 text-gold mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-display font-medium">{item.label}</div>
                <div className="text-xs text-muted-foreground mt-1">{item.body}</div>
              </div>
            </div>
          </TacticalPanel>
        ))}
      </div>

      <TacticalPanel label="SESSION CONTROL" className="mt-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="font-display font-medium">Sign out</div>
            <div className="text-xs text-muted-foreground mt-1">End this browser session. Other devices remain signed in.</div>
          </div>
          <GoldButton variant="outline" size="sm" disabled={signingOut} onClick={signOut} className="border-destructive/40 text-destructive hover:bg-destructive/10">
            {signingOut ? "Signing out…" : "Sign out"}
          </GoldButton>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      </TacticalPanel>

      <div className="mt-6 flex items-center justify-center gap-2 text-telemetry">
        <User className="size-3"/> SESSION · AUTHENTICATED
      </div>
    </div>
  );
}
