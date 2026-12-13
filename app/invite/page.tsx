import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/ui/Logo";
import { AcceptInvite } from "./AcceptInvite";

export const metadata: Metadata = { title: "Accept your invite" };

/* Someone invited by their company admin sets a password and an authenticator app here, then lands in Subvera. */
export default function InvitePage() {
  return (
    <main className="flex min-h-screen flex-col bg-white px-10 py-9 max-md:px-5 max-md:py-6">
      <Logo width={118} priority />
      <div className="flex flex-1 items-center justify-center py-12">
        {/* The token comes from the query string, which needs a Suspense boundary to prerender. */}
        <Suspense fallback={null}>
          <AcceptInvite />
        </Suspense>
      </div>
      <p className="text-center text-[12.5px] leading-relaxed text-fg-subtle">
        Subvera flags issues for your engineers to judge. It doesn&rsquo;t certify compliance.
      </p>
    </main>
  );
}
