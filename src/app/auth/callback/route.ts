import { NextResponse } from "next/server";
import { supabaseServer } from "@/server/supabase";

/** Where to go after sign-in. Never another site. */
function safeNext(url: URL): URL {
  const home = new URL("/", url.origin);
  const next = url.searchParams.get("next") ?? "/";
  if (!URL.canParse(next, url.origin)) return home;
  const target = new URL(next, url.origin);
  return target.origin === url.origin ? target : home;
}

function redirect(url: URL) {
  // The reply sets the session cookie, so no cache may keep it.
  return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return redirect(safeNext(url));
  }
  return redirect(new URL("/signin?error=1", url.origin));
}
