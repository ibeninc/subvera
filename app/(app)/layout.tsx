import { AppProvider } from "@/components/app/AppContext";
import { AppShell } from "@/components/app/AppShell";

/*
 * App screens need the signed-in user's data, which AppProvider fetches in the browser (the token lives
 * in browser storage). Until then it shows a loading gate.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <AppShell>{children}</AppShell>
    </AppProvider>
  );
}
