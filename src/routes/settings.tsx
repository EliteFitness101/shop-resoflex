import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { TacticalPanel } from "@/components/TacticalPanel";
import { GoldButton } from "@/components/GoldButton";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Shield, User } from "lucide-react";

export const Route = createFileRoute("/settings")({
  component: Settings,
  head: () => ({
    meta: [
      { title: "Settings — ResoFlex OS™" },
      { name: "description", content: "Private account settings." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});

function Settings() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signOut = async () => {
    setBusy(true);
    setError(null);
    const { error: signOutError } = await supabase.auth.signOut();
    setBusy(false);
    if (signOutError) {
      setError("Sign out could not be completed. Please try again.");
      return;
    }
    await navigate({ to: "/login" });
  };

  if (loading) {
    return <div className="mx-auto max-w-3xl px-4 sm:px-6 py-16 text-center text-sm text-muted-foreground">Checking account session…</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 sm:px-6 py-16 text-center">
        <Shield className="size-8 mx-auto text-gold" />
        <h1 className="font-display text-2xl font-bold mt-4">Sign in required</h1>
        <p className="text-sm text-muted-foreground mt-2">Account settings are private and available only after authentication.</p>
        <Link to="/login" className="inline-block mt-5"><GoldButton>Sign in</GoldButton></Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10">
      <div className="text-telemetry mb-2">// PRIVATE ACCOUNT</div>
      <h1 className="font-display text-4xl font-bold">Account Settings</h1>
      <TacticalPanel label="AUTHENTICATED IDENTITY" className="mt-8">
        <div className="flex items-center gap-4">
          <div className="size-14 rounded-full bg-gradient-gold grid place-items-center text-primary-foreground"><User className="size-6" /></div>
          <div className="min-w-0">
            <div className="font-display font-semibold">Signed-in account</div>
            <div className="text-sm text-muted-foreground break-all">{user.email ?? "Email not supplied by identity provider"}</div>
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-5">Only identity information returned by the active authenticated session is displayed here. Profile, security and notification controls are not represented as configurable until their respective services are connected.</p>
      </TacticalPanel>
      <TacticalPanel label="SESSION" className="mt-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="font-display font-medium">Sign out</div>
            <div className="text-xs text-muted-foreground mt-1">End the current authenticated session.</div>
          </div>
          <GoldButton variant="outline" size="sm" disabled={busy} onClick={signOut}>{busy ? "SIGNING OUT…" : "SIGN OUT"}</GoldButton>
        </div>
        {error && <p role="alert" className="text-sm text-destructive mt-3">{error}</p>}
      </TacticalPanel>
    </div>
  );
}
