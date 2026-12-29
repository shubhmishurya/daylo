import type { Metadata } from "next";
import { Page } from "@/components/page";

export const metadata: Metadata = { title: "Goals" };

export default function GoalsPage() {
  return (
    <Page title="Goals">
      <p className="text-muted">Don’t wait for Monday. Start something today.</p>
    </Page>
  );
}
