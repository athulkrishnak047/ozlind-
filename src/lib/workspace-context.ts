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
      instructions: (project.instructions || "").slice(0, 2500),
      files: (project.files || []).slice(0, 4).map((file) => ({
        name: file.name.slice(0, 180),
        excerpt: file.content.slice(0, 1200)
      }))
    };
  }
  if (memoryEnabled) {
    payload.savedMemory = memories.slice(0, 8).map((memory) => ({
      category: memory.category.slice(0, 24),
      note: memory.content.slice(0, 350)
    }));
  }
  if (!payload.project && !payload.savedMemory?.length) return "";
  let serialized = JSON.stringify(payload);
  while (serialized.length > 10_000) {
    if (payload.savedMemory?.length) payload.savedMemory.pop();
    else if (payload.project?.files.length) payload.project.files.pop();
    else if (payload.project?.instructions) payload.project.instructions = payload.project.instructions.slice(0, Math.floor(payload.project.instructions.length / 2));
    else if (payload.project?.description) payload.project.description = payload.project.description.slice(0, Math.floor(payload.project.description.length / 2));
    else return "";
    serialized = JSON.stringify(payload);
  }
  return serialized;
}
