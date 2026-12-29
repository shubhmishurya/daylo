"use client";

import { useEffect, type ReactNode } from "react";
import { Button } from "@/components/button";
import { MessagePage } from "@/components/message-page";
import { ApiError } from "@/lib/api";
import { SetupForm } from "./setup-form";
import { useProfile } from "./use-profile";

/** Shows the app once the profile is loaded, and the setup screen to new users. */
export function ProfileGate({ children }: { children: ReactNode }) {
  const { data, error, refetch, isFetching } = useProfile();
  const code = error instanceof ApiError ? error.code : undefined;

  useEffect(() => {
    if (code !== "not_signed_in") return;
    const { pathname, search } = window.location;
    window.location.replace(`/signin?next=${encodeURIComponent(pathname + search)}`);
  }, [code]);

  if (code === "profile_missing") return <SetupForm />;
  if (code === "account_closing") {
    return <MessagePage title="We’re deleting your account">You can close this page.</MessagePage>;
  }
  if (data && code !== "not_signed_in") return children;
  if (error && code !== "not_signed_in") {
    return (
      <MessagePage title="This didn’t load">
        <Button onClick={() => refetch()} pending={isFetching}>Try again</Button>
      </MessagePage>
    );
  }
  return <Loading />;
}

/** Appears only after 0.3 seconds, so a quick load does not flicker (9.1). */
function Loading() {
  return (
    <main aria-busy className="appear-late mx-auto max-w-160 px-4 pt-6">
      <p role="status" className="sr-only">Loading</p>
      <div className="h-9 w-32 rounded-field bg-shade-0" />
      <div className="mt-6 h-36 rounded-card bg-shade-0" />
      <div className="mt-3 h-16 rounded-control bg-shade-0" />
    </main>
  );
}
