"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { supabaseBrowser } from "@/lib/supabase-browser";

export function GoogleButton({ next, failed }: { next: string; failed: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(failed);

  async function signIn() {
    setPending(true);
    setError(false);
    const callback = new URL("/auth/callback", window.location.origin);
    callback.searchParams.set("next", next);
    const result = await supabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback.href },
    });
    if (result.error) {
      setPending(false);
      setError(true);
    } // otherwise the browser is already on its way to Google
  }

  return (
    <>
      <Button onClick={signIn} pending={pending}>Continue with Google</Button>
      <p role="alert" className="mt-3 min-h-6 text-error">{error && "Sign-in didn’t finish. Try again."}</p>
    </>
  );
}
