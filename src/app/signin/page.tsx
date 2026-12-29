import type { Metadata } from "next";
import { AppIcon } from "@/components/logo";
import { GoogleButton } from "@/features/account/google-button";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/signin">) {
  const { next, error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-100 flex-col items-center px-4 py-14 text-center">
      <AppIcon className="size-24" />
      <h1 className="mt-6 text-number leading-none font-bold tracking-tighter">daylo.</h1>
      <p className="mt-5 text-section font-bold">Make today count.</p>
      <p className="mt-1 text-muted">Your day. Your goals. Your progress.</p>
      <div className="mt-10 w-full">
        <GoogleButton next={typeof next === "string" ? next : "/"} failed={error !== undefined} />
      </div>
    </main>
  );
}
