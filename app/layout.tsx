import type { Metadata } from "next";
import AppNav from "@/components/app-nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "TFT Friends Ladder",
  description: "The Set 19 friends ranked race and community Pick’ems.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><AppNav />{children}</body></html>;
}
