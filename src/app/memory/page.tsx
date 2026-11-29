import type { Metadata } from "next";
import { MemoryPanel } from "@/components/memory-panel";
export const metadata: Metadata = { title: "Memory", robots: { index: false, follow: false } };
export default function MemoryPage() { return <MemoryPanel />; }
