import type { Metadata } from "next";
import { AddonsAdmin } from "./AddonsAdmin";

export const metadata: Metadata = { title: "Add-ons" };

export default function Page() {
  return <AddonsAdmin />;
}
