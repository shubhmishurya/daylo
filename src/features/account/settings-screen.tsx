"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/button";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { useProfile } from "./use-profile";

export function SettingsScreen() {
  const client = useQueryClient();
  const { data } = useProfile();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setPending(true);
    setFailed(false);
    const { error } = await supabaseBrowser().auth.signOut({ scope: "local" }); // this device only
    if (error) {
      setPending(false);
      setFailed(true);
      return;
    }
    client.clear();
    window.location.replace("/signin");
  }

  return (
    <>
      <div className="rounded-card bg-pale-sage p-5">
        <p className="text-section font-bold">{data?.displayName}</p>
        <p className="text-small">{data?.timezone}</p>
      </div>
      <Button variant="outlined" onClick={signOut} pending={pending} className="mt-6">Sign out</Button>
      <p role="alert" className="mt-3 text-error">{failed && "Couldn’t sign out. Try again."}</p>
    </>
  );
}
