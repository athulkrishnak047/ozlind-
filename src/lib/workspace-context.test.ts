import { describe, expect, it } from "vitest";
import { buildWorkspaceContext } from "./workspace-context";

describe("buildWorkspaceContext", () => {
  it("returns no context when there is no selected project and memory is disabled", () => {
    expect(buildWorkspaceContext(null, [{ category: "preference", content: "Be concise" }], false)).toBe("");
  });
  it("includes project guidance and only bounded project files", () => {
    const context = JSON.parse(buildWorkspaceContext({
      name: "Ozlind",
      description: "AI platform",
      instructions: "Prefer TypeScript",
      files: Array.from({ length: 6 }, (_, index) => ({ name: `file-${index}.ts`, content: "x".repeat(5000) }))
    })) as { project: { files: Array<{ name: string; excerpt: string }> } };
    expect(context.project.files).toHaveLength(4);
    expect(context.project.files[0].excerpt).toHaveLength(1200);
  });
  it("includes personal memory only after explicit opt-in", () => {
    const memories = [{ category: "preference", content: "Use practical examples" }];
    expect(buildWorkspaceContext(null, memories, false)).toBe("");
    expect(JSON.parse(buildWorkspaceContext(null, memories, true))).toEqual({
      savedMemory: [{ category: "preference", note: "Use practical examples" }]
    });
  });
  it("caps the final serialized payload", () => {
    const context = buildWorkspaceContext({
      name: "A",
      description: "x".repeat(500),
      instructions: "y".repeat(4000),
      files: Array.from({ length: 4 }, (_, index) => ({ name: `f${index}`, content: "z".repeat(3000) }))
    }, Array.from({ length: 8 }, () => ({ category: "goal", content: "m".repeat(500) })), true);
    expect(context.length).toBeLessThanOrEqual(10_000);\n    expect(() => JSON.parse(context)).not.toThrow();
  });
});
