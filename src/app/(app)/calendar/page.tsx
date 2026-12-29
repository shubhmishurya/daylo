import type { Metadata } from "next";
import { Page } from "@/components/page";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage() {
  return (
    <Page title="Calendar" wide>
      <p className="text-muted">Your calendar will appear here.</p>
    </Page>
  );
}
