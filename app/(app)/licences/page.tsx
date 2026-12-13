import type { Metadata } from "next";
import { Licences } from "./Licences";

export const metadata: Metadata = { title: "Standard licences" };

export default function Page() {
  return <Licences />;
}
