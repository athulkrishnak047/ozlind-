import type { Metadata } from "next";
import { LandingPage } from "@/components/landing-page";
export const metadata: Metadata = {
  title: "About Ozlind",
  description: "Explore the Ozlind AI workspace and its capabilities."
};
export default function AboutPage() { return <LandingPage />; }
