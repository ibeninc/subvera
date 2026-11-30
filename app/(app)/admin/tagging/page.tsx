import type { Metadata } from "next";
import { TaggingAdmin } from "./TaggingAdmin";

export const metadata: Metadata = { title: "Tagging" };

export default function Page() {
  return <TaggingAdmin />;
}
