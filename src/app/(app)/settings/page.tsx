import type { Metadata } from "next";
import { Page } from "@/components/page";
import { SettingsScreen } from "@/features/account/settings-screen";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Page title="Settings">
      <SettingsScreen />
    </Page>
  );
}
