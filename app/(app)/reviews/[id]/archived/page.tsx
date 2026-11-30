import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewArchived } from "./ReviewArchived";

export const metadata: Metadata = { title: "Review archived" };

export default function Page() {
  // ReviewArchived reads the id from the URL, so it renders inside a Suspense boundary.
  return (
    <Suspense>
      <ReviewArchived />
    </Suspense>
  );
}
