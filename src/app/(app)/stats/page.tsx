import type { Metadata } from "next";
import { Page } from "@/components/page";

export const metadata: Metadata = { title: "Stats" };

export default function StatsPage() {
  return (
    <Page title="Stats">
      <p className="text-muted">Your first stats appear tomorrow.</p>
    </Page>
  );
}
