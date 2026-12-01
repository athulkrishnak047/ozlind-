import { describe, expect, it } from "vitest";
import { parseMarkdown } from "./markdown";

describe("parseMarkdown", () => {
  it("parses headings, paragraphs, and lists", () => {
    expect(parseMarkdown("# Title\nA paragraph.\n\n- first\n- second")).toEqual([
      { kind: "heading", level: 1, text: "Title" }, { kind: "paragraph", text: "A paragraph." },
      { kind: "unordered-list", items: ["first", "second"] }
    ]);
  });
  it("preserves fenced code and language labels", () => {
    const fence = "\x60\x60\x60";
    expect(parseMarkdown("Before\n\n" + fence + "ts\nconst answer = 42;\n" + fence + "\nAfter")).toEqual([
      { kind: "paragraph", text: "Before" }, { kind: "code", language: "ts", code: "const answer = 42;" },
      { kind: "paragraph", text: "After" }
    ]);
  });
  it("parses responsive markdown table data", () => {
    expect(parseMarkdown("| Plan | Price |\n| --- | ---: |\n| Basic | Free |")).toEqual([
      { kind: "table", headers: ["Plan", "Price"], rows: [["Basic", "Free"]] }
    ]);
  });
  it("validates chart payloads", () => {
    const fence = "\x60\x60\x60";
    expect(parseMarkdown(fence + "chart\n{\"type\":\"bar\",\"data\":[{\"label\":\"Jan\",\"value\":4}]}\n" + fence)[0].kind).toBe("chart");
    expect(parseMarkdown(fence + "chart\n{\"type\":\"bar\",\"data\":[{\"label\":\"Jan\",\"value\":\"NaN\"}]}\n" + fence)[0].kind).toBe("code");
  });
  it("validates bounded flowchart nodes and edges", () => {
    const fence = "\x60\x60\x60";
    const flow = { title: "Decision", nodes: [{ id: "start", label: "Start", shape: "start" }, { id: "done", label: "Done", shape: "end" }], edges: [{ from: "start", to: "done", label: "Yes" }] };
    expect(parseMarkdown(fence + "flowchart\n" + JSON.stringify(flow) + "\n" + fence)[0].kind).toBe("flowchart");
    expect(parseMarkdown(fence + "flowchart\n{\"nodes\":[],\"edges\":[]}\n" + fence)[0].kind).toBe("code");
  });
  it("parses display math blocks", () => {
    expect(parseMarkdown("$$\nx^2 + 1\n$$")).toEqual([{ kind: "math", expression: "x^2 + 1", display: true }]);
  });
  it("parses ordered lists, quotes, and rules", () => {
    expect(parseMarkdown("1. first\n2. second\n\n> quoted\n> line\n\n---")).toEqual([
      { kind: "ordered-list", items: ["first", "second"] }, { kind: "quote", text: "quoted\nline" }, { kind: "rule" }
    ]);
  });
  it("keeps raw HTML as text", () => {
    expect(parseMarkdown("<script>alert(1)</script>")).toEqual([{ kind: "paragraph", text: "<script>alert(1)</script>" }]);
  });
});
