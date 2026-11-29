import type { Metadata } from "next";
import { ProjectsPanel } from "@/components/projects-panel";
export const metadata: Metadata = { title: "Projects", robots: { index: false, follow: false } };
export default function ProjectsPage() { return <ProjectsPanel />; }
