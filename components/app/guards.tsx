"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useApp } from "@/components/app/AppContext";

/*
 * Company pages (Project settings, Members, Standard licences) are for company admins, and the Subvera admin
 * pages for super admins. The sidebar hides the links; anyone who opens the URL anyway is sent to Reviews.
 * The API refuses them too, so this is about not showing a page that can't work.
 */
export function RequireRole({ role, children }: { role: "admin" | "superadmin"; children: ReactNode }) {
  const router = useRouter();
  const { me, isAdmin } = useApp();
  const allowed = role === "admin" ? isAdmin : me.superadmin;
  useEffect(() => {
    if (!allowed) router.replace("/reviews");
  }, [allowed, router]);
  return allowed ? <>{children}</> : null;
}
