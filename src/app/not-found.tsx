import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-160 px-4 py-16">
      <h1 className="text-title font-bold tracking-tight">We couldn’t find that page</h1>
      <Link href="/" className="mt-4 inline-flex min-h-11 items-center font-semibold text-green">
        Go to My Day
      </Link>
    </main>
  );
}
