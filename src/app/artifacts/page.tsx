import type { Metadata } from "next";
import { ArtifactsPanel } from "@/components/artifacts-panel";
export const metadata: Metadata = { title: "Artifacts", robots: { index: false, follow: false } };
export default function ArtifactsPage() { return <ArtifactsPanel />; }
