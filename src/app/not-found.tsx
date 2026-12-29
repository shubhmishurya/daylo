import Link from "next/link";
import { MessagePage } from "@/components/message-page";

export default function NotFound() {
  return (
    <MessagePage title="We couldn’t find that page">
      <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-green">
        Go to My Day
      </Link>
    </MessagePage>
  );
}
