import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const googleVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim();

export const metadata: Metadata = {
  title: { default: "Vigilens", template: "%s | Vigilens" },
  description: "Report local issues and follow their progress with your community.",
  verification: googleVerification ? { google: googleVerification } : undefined,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
