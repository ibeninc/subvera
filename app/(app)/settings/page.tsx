import type { Metadata } from "next";
import { SettingsPage } from "./SettingsPage";

export const metadata: Metadata = { title: "Project settings" };

export default function Page() {
  return <SettingsPage />;
}
