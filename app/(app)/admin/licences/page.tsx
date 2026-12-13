import type { Metadata } from "next";
import { LicenceVerification } from "./LicenceVerification";

export const metadata: Metadata = { title: "Licence verification" };

export default function Page() {
  return <LicenceVerification />;
}
