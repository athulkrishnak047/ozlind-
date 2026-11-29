import type { Metadata, Viewport } from "next";
import { siteUrl } from "@/lib/site";
import "./globals.css";
import "./ozlind-design.css";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { default: "Ozlind — Think clearly. Build boldly.", template: "%s · Ozlind" },
  description: "Ozlind is a thoughtful AI workspace for exploring ideas, researching, creating, and solving problems.",
  applicationName: "Ozlind",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Ozlind — Think clearly. Build boldly.",
    description: "A clearer space to think, create, research, and move forward with AI.",
    siteName: "Ozlind",
    type: "website"
  },
  twitter: {
    card: "summary_large_image",
    title: "Ozlind — Think clearly. Build boldly.",
    description: "A clearer space to think, create, research, and move forward with AI."
  },
  robots: { index: true, follow: true }
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "light dark"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><body><ThemeProvider>{children}</ThemeProvider></body></html>;
}
