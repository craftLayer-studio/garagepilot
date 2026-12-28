import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "https://garagepilot.craftlayer.store"),
  title: { default: "GaragePilot: digital job cards for Indian garages", template: "%s | GaragePilot" },
  description:
    "Digital job cards, line-by-line estimate approvals, bills with or without GST, UPI, parts stock and service-due reminders for car and bike garages, car wash and detailing studios.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
