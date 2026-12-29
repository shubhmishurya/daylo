import type { Metadata } from "next";
import { Page } from "@/components/page";

export const metadata: Metadata = { title: "My Day" };

export default function MyDayPage() {
  return (
    <Page title="Today">
      <p className="text-muted">Nothing planned yet.</p>
    </Page>
  );
}
