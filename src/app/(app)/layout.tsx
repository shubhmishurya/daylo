import { Navigation } from "@/components/navigation";
import { QueryProvider } from "@/components/query-provider";
import { ProfileGate } from "@/features/account/profile-gate";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <QueryProvider>
      <ProfileGate>
        <Navigation />
        {/* Bottom padding keeps content clear of the floating bar. */}
        <main className="px-4 pt-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:ml-56 lg:px-10 lg:py-10">
          {children}
        </main>
      </ProfileGate>
    </QueryProvider>
  );
}
