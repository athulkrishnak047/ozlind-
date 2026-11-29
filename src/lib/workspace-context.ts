export type WorkspaceProjectContext = {
  name: string;
  description?: string | null;
  instructions?: string | null;
  files?: Array<{ name: string; content: string }>;
};
export type WorkspaceMemoryContext = { category: string; content: string };

/** Build a small, deterministic prompt context. Saved notes are only included when explicitly enabled. */
export function buildWorkspaceContext(
  project?: WorkspaceProjectContext | null,
  memories: WorkspaceMemoryContext[] = [],
  memoryEnabled = false
): string {
  const payload: {
    project?: { name: string; description: string; instructions: string; files: Array<{ name: string; excerpt: string }> };
    savedMemory?: Array<{ category: string; note: string }>;
  } = {};
  if (project) {
    payload.project = {
      name: project.name.slice(0, 80),
      description: (project.description || "").slice(0, 500),
      instructions: (project.instructions || "").slice(0, 4000),
      files: (project.files || []).slice(0, 4).map((file) => ({
        name: file.name.slice(0, 180),
        excerpt: file.content.slice(0, 3000)
      }))
    };
  }
  if (memoryEnabled) {
    payload.savedMemory = memories.slice(0, 8).map((memory) => ({
      category: memory.category.slice(0, 24),
      note: memory.content.slice(0, 500)
    }));
  }
  if (!payload.project && !payload.savedMemory?.length) return "";
  return JSON.stringify(payload).slice(0, 10_000);
}
