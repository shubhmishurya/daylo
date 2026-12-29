import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const OPEN = ["/signin", "/auth/", "/privacy", "/terms", "/api/"];

/** Renews the session and sends signed-out visitors to /signin. API routes answer 401 themselves. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (items, headers) => {
          items.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          // Stops caches from giving one person's session to another.
          Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
        },
      },
    },
  );
  const { data } = await supabase.auth.getClaims(); // also renews an expiring session
  const { pathname, search } = request.nextUrl;
  if (data || OPEN.some((path) => pathname.startsWith(path))) return response;

  const url = new URL("/signin", request.url);
  if (pathname !== "/") url.searchParams.set("next", pathname + search);
  const redirect = NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie)); // clears a dead session
  return redirect;
}

export const config = {
  matcher: ["/((?!_next/|icons/|icon.svg|manifest.webmanifest|favicon.ico).*)"],
};
