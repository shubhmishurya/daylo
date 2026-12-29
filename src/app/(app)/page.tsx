import type { Metadata } from "next";
import { Page } from "@/components/page";
import { Avatar } from "@/features/account/avatar";

export const metadata: Metadata = { title: "My Day" };

export default function MyDayPage() {
  return (
    <Page title="Today" action={<Avatar />}>
      <p className="text-muted">Nothing planned yet.</p>
    </Page>
  );
}
