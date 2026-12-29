"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/button";
import { MessagePage } from "@/components/message-page";
import { api, ApiError } from "@/lib/api";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { deviceTimeZone, timeZones } from "@/lib/time-zones";
import { newProfileSchema, type NewProfile, type Profile } from "@/shared/schemas";
import { PROFILE_KEY } from "./use-profile";

const FIELD = "mt-2 min-h-12 w-full rounded-field border-2 border-sage bg-white px-3 text-body";

/** The one step between the first sign-in and My Day (7.2). */
export function SetupForm() {
  const client = useQueryClient();
  const nameInput = useRef<HTMLInputElement>(null);
  const [typedName, setTypedName] = useState<string>();
  const [googleName, setGoogleName] = useState("");
  const [timezone, setTimezone] = useState(deviceTimeZone);
  const [nameError, setNameError] = useState<string>();
  const name = typedName ?? googleName;

  useEffect(() => {
    void supabaseBrowser().auth.getSession().then(({ data }) => {
      const fullName: unknown = data.session?.user.user_metadata?.full_name;
      if (typeof fullName === "string") setGoogleName(fullName.slice(0, 50));
    });
  }, []);

  const save = useMutation({
    mutationFn: (profile: NewProfile) => api<Profile>("PUT", "/me", profile),
    onSuccess: (profile) => client.setQueryData(PROFILE_KEY, profile),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = newProfileSchema.safeParse({ displayName: name, timezone, weekStart: 1 });
    if (result.success) {
      setNameError(undefined);
      save.mutate(result.data);
    } else {
      setNameError(result.error.issues[0].message); // the time zone comes from a list, so it is the name
      nameInput.current?.focus();
    }
  }

  return (
    <MessagePage title="Welcome to Daylo">
      <form onSubmit={submit} noValidate className="grid gap-6">
        <div>
          <label htmlFor="name" className="font-semibold">Name</label>
          <input
            id="name"
            ref={nameInput}
            value={name}
            onChange={(event) => setTypedName(event.target.value)}
            autoComplete="name"
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? "name-error" : undefined}
            className={FIELD}
          />
          {nameError && <p id="name-error" className="mt-2 text-error">{nameError}</p>}
        </div>
        <div>
          <label htmlFor="timezone" className="font-semibold">Time zone</label>
          <select id="timezone" value={timezone} onChange={(event) => setTimezone(event.target.value)} aria-describedby="timezone-help" className={FIELD}>
            {timeZones().map((zone) => <option key={zone}>{zone}</option>)}
          </select>
          <p id="timezone-help" className="mt-2 text-small text-muted">This decides when your day starts and ends.</p>
        </div>
        <div>
          <Button type="submit" pending={save.isPending}>Continue</Button>
          <p role="alert" className="mt-3 text-error">
            {save.error && (save.error instanceof ApiError ? save.error.message : "Couldn’t save. Try again.")}
          </p>
        </div>
      </form>
    </MessagePage>
  );
}
