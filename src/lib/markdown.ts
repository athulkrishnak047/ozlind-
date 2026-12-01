export type ChartDatum = { label: string; value: number };
export type ChartSpec = { type: "bar" | "line" | "pie"; title?: string; description?: string; data: ChartDatum[] };
export type FlowNode = { id: string; label: string; shape: "start" | "process" | "decision" | "end" };
export type FlowEdge = { from: string; to: string; label?: string };
export type FlowchartSpec = { title?: string; nodes: FlowNode[]; edges: FlowEdge[] };
export type MarkdownBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "heading"; level: number; text: string }
  | { kind: "unordered-list"; items: string[] }
  | { kind: "ordered-list"; items: string[] }
  | { kind: "quote"; text: string }
  | { kind: "code"; language: string; code: string }
  | { kind: "math"; expression: string; display: boolean }
  | { kind: "flowchart"; flowchart: FlowchartSpec }
  | { kind: "table"; headers: string[]; rows: string[][] }
  | { kind: "chart"; chart: ChartSpec }
  | { kind: "rule" };

function isBlockStart(line: string): boolean {
  return /^#{1,6}\s+/.test(line) || /^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(line) ||
    /^>\s?/.test(line) || /^\s*(?:---+|___+|\*\*\*+)\s*$/.test(line);
}
function splitTableRow(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}
function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}
function parseChart(source: string): ChartSpec | null {
  try {
    const value: unknown = JSON.parse(source);
    if (!value || typeof value !== "object") return null;
    const chart = value as Record<string, unknown>;
    if (chart.type !== "bar" && chart.type !== "line" && chart.type !== "pie") return null;
    if (!Array.isArray(chart.data) || chart.data.length < 1 || chart.data.length > 12) return null;
    const data: ChartDatum[] = [];
    for (const item of chart.data) {
      if (!item || typeof item !== "object") return null;
      const datum = item as Record<string, unknown>;
      if (typeof datum.label !== "string" || datum.label.length > 48 ||
          typeof datum.value !== "number" || !Number.isFinite(datum.value) || Math.abs(datum.value) > 1e12) return null;
      data.push({ label: datum.label, value: datum.value });
    }
    return { type: chart.type, ...(typeof chart.title === "string" ? { title: chart.title.slice(0, 100) } : {}),
      ...(typeof chart.description === "string" ? { description: chart.description.slice(0, 240) } : {}), data };
  } catch { return null; }
}
function parseFlowchart(source: string): FlowchartSpec | null {
  try {
    const value: unknown = JSON.parse(source);
    if (!value || typeof value !== "object") return null;
    const flow = value as Record<string, unknown>;
    if (!Array.isArray(flow.nodes) || !Array.isArray(flow.edges) || flow.nodes.length < 2 || flow.nodes.length > 8 || flow.edges.length > 12) return null;
    const nodes: FlowNode[] = [];
    const ids = new Set<string>();
    for (const item of flow.nodes) {
      if (!item || typeof item !== "object") return null;
      const node = item as Record<string, unknown>;
      if (typeof node.id !== "string" || !/^[a-zA-Z0-9_-]{1,24}$/.test(node.id) || ids.has(node.id) ||
          typeof node.label !== "string" || !node.label.trim() || node.label.length > 72 ||
          !["start", "process", "decision", "end"].includes(String(node.shape))) return null;
      ids.add(node.id);
      nodes.push({ id: node.id, label: node.label, shape: node.shape as FlowNode["shape"] });
    }
    const edges: FlowEdge[] = [];
    for (const item of flow.edges) {
      if (!item || typeof item !== "object") return null;
      const edge = item as Record<string, unknown>;
      if (typeof edge.from !== "string" || typeof edge.to !== "string" || !ids.has(edge.from) || !ids.has(edge.to) || edge.from === edge.to) return null;
      if (edge.label !== undefined && (typeof edge.label !== "string" || edge.label.length > 32)) return null;
      edges.push({ from: edge.from, to: edge.to, ...(typeof edge.label === "string" ? { label: edge.label } : {}) });
    }
    return { ...(typeof flow.title === "string" ? { title: flow.title.slice(0, 100) } : {}), nodes, edges };
  } catch { return null; }
}
function parseTextBlocks(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) { index += 1; continue; }
    if (line.trim() === "$$" || line.trim() === "\\[") {
      const closing = line.trim() === "$$" ? "$$" : "\\]";
      const expression: string[] = [];
      index += 1;
      while (index < lines.length && lines[index].trim() !== closing) { expression.push(lines[index]); index += 1; }
      if (index < lines.length) index += 1;
      if (expression.length) blocks.push({ kind: "math", expression: expression.join("\n"), display: true });
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) { blocks.push({ kind: "heading", level: heading[1].length, text: heading[2].trim() }); index += 1; continue; }
    if (index + 1 < lines.length && line.includes("|") && isTableSeparator(lines[index + 1])) {
      const headers = splitTableRow(line);
      const separators = splitTableRow(lines[index + 1]);
      if (headers.length === separators.length) {
        index += 2;
        const rows: string[][] = [];
        while (index < lines.length && lines[index].includes("|") && lines[index].trim()) {
          const row = splitTableRow(lines[index]);
          rows.push(headers.map((_, cellIndex) => row[cellIndex] || ""));
          index += 1;
        }
        blocks.push({ kind: "table", headers, rows }); continue;
      }
    }
    if (/^\s*(?:---+|___+|\*\*\*+)\s*$/.test(line)) { blocks.push({ kind: "rule" }); index += 1; continue; }
    if (/^>\s?/.test(line)) {
      const quote: string[] = [];
      while (index < lines.length && /^>\s?/.test(lines[index])) { quote.push(lines[index].replace(/^>\s?/, "")); index += 1; }
      blocks.push({ kind: "quote", text: quote.join("\n") }); continue;
    }
    const unordered = /^\s*[-*+]\s+(.*)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (unordered || ordered) {
      const items: string[] = [];
      const kind = unordered ? "unordered-list" : "ordered-list";
      while (index < lines.length) {
        const item = kind === "unordered-list" ? /^\s*[-*+]\s+(.*)$/.exec(lines[index]) : /^\s*\d+[.)]\s+(.*)$/.exec(lines[index]);
        if (!item) break;
        items.push(item[1]); index += 1;
      }
      blocks.push({ kind, items }); continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index]) &&
      lines[index].trim() !== "$$" && lines[index].trim() !== "\\[" &&
      !(index + 1 < lines.length && lines[index].includes("|") && isTableSeparator(lines[index + 1]))) {
      paragraph.push(lines[index]); index += 1;
    }
    if (!paragraph.length) { paragraph.push(lines[index]); index += 1; }
    blocks.push({ kind: "paragraph", text: paragraph.join("\n") });
  }
  return blocks;
}
export function parseMarkdown(source: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  const fence = /\x60{3}([^\n\x60]*)(?:\n)([\s\S]*?)\x60{3}/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = fence.exec(source)) !== null) {
    blocks.push(...parseTextBlocks(source.slice(cursor, match.index)));
    const language = match[1].trim().slice(0, 32).toLowerCase();
    const code = match[2].replace(/\n$/, "");
    const chart = language === "chart" ? parseChart(code) : null;
    const flowchart = language === "flowchart" ? parseFlowchart(code) : null;
    if (chart) blocks.push({ kind: "chart", chart });
    else if (flowchart) blocks.push({ kind: "flowchart", flowchart });
    else if (language === "math" || language === "latex") blocks.push({ kind: "math", expression: code, display: true });
    else blocks.push({ kind: "code", language, code });
    cursor = match.index + match[0].length;
  }
  blocks.push(...parseTextBlocks(source.slice(cursor)));
  return blocks;
}
