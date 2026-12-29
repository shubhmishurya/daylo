import type { Metadata } from "next";
import { Page } from "@/components/page";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Page title="Settings">
      <p className="text-muted">Your settings will appear here.</p>
    </Page>
  );
}
