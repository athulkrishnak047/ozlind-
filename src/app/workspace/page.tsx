import type { Metadata } from "next";
import { ChatWorkspace } from "@/components/chat-workspace";

export const metadata: Metadata = {
  title: "Workspace",
  description: "Your private, browser-local Ozlind AI workspace.",
  robots: { index: false, follow: false }
};

export default function WorkspacePage() {
  return <ChatWorkspace />;
}
