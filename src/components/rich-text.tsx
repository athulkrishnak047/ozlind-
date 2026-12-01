"use client";

import { createElement, useId, useState, type ReactNode } from "react";
import { parseMarkdown, type ChartSpec, type FlowchartSpec, type MarkdownBlock } from "@/lib/markdown";
import { OzlindIcon } from "./ozlind-icon";

function safeHref(value: string): string | null {
  try { const url = new URL(value); return url.protocol === "https:" || url.protocol === "http:" ? url.href : null; }
  catch { return null; }
}

const mathSymbols: Record<string, string> = {
  alpha:"α", beta:"β", gamma:"γ", delta:"δ", theta:"θ", lambda:"λ", mu:"μ", pi:"π", sigma:"σ",
  omega:"ω", Gamma:"Γ", Delta:"Δ", Theta:"Θ", Pi:"Π", Sigma:"Σ", Omega:"Ω",
  times:"×", cdot:"·", pm:"±", leq:"≤", geq:"≥", neq:"≠", approx:"≈", infty:"∞",
  sum:"∑", prod:"∏", int:"∫", partial:"∂", sqrt:"√", rightarrow:"→", leftarrow:"←",
  leftrightarrow:"↔", to:"→", div:"÷"
};

function readMathGroup(source: string, start: number): [string, number] {
  let index = start;
  while (source[index] === " ") index += 1;
  if (source[index] !== "{") return [source[index] || "", Math.min(source.length, index + 1)];
  let depth = 1;
  const begin = ++index;
  while (index < source.length && depth > 0) {
    if (source[index] === "{") depth += 1;
    if (source[index] === "}") depth -= 1;
    index += 1;
  }
  return [source.slice(begin, depth === 0 ? index - 1 : index), index];
}

function mathElement(tag: string, props: Record<string, unknown> | null, ...children: ReactNode[]): ReactNode {
  return createElement(tag, props, ...children);
}
function parseMathSequence(source: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (char === " ") { nodes.push(mathElement("mspace", { width: "0.25em", key: index })); index += 1; continue; }
    if (char === "^" || char === "_") {
      const [group, next] = readMathGroup(source, index + 1);
      const base = nodes.pop() ?? mathElement("mi", null, "");
      nodes.push(char === "^"
        ? mathElement("msup", { key: index }, base, mathElement("mrow", null, ...parseMathSequence(group)))
        : mathElement("msub", { key: index }, base, mathElement("mrow", null, ...parseMathSequence(group))));
      index = next; continue;
    }
    if (char === "\\") {
      let end = index + 1;
      while (end < source.length && /[a-zA-Z]/.test(source[end])) end += 1;
      const command = source.slice(index + 1, end) || source[end] || "";
      if (command === "frac") {
        const [numerator, afterNumerator] = readMathGroup(source, end);
        const [denominator, afterDenominator] = readMathGroup(source, afterNumerator);
        nodes.push(mathElement("mfrac", { key: index },
          mathElement("mrow", null, ...parseMathSequence(numerator)),
          mathElement("mrow", null, ...parseMathSequence(denominator))));
        index = afterDenominator; continue;
      }
      if (command === "sqrt") {
        const [inside, next] = readMathGroup(source, end);
        nodes.push(mathElement("msqrt", { key: index }, mathElement("mrow", null, ...parseMathSequence(inside))));
        index = next; continue;
      }
      if (command === "text" || command === "mathrm" || command === "mathbf") {
        const [inside, next] = readMathGroup(source, end);
        nodes.push(command === "text"
          ? mathElement("mtext", { key: index }, inside)
          : mathElement("mi", { key: index, mathvariant: command === "mathbf" ? "bold" : "normal" }, inside));
        index = next; continue;
      }
      if (mathSymbols[command]) {
        nodes.push(/[a-zA-Z]/.test(mathSymbols[command][0])
          ? mathElement("mi", { key: index }, mathSymbols[command])
          : mathElement("mo", { key: index }, mathSymbols[command]));
        index = end; continue;
      }
      nodes.push(mathElement("mtext", { key: index }, command));
      index = Math.max(end, index + 1); continue;
    }
    if (/[0-9]/.test(char)) {
      let end = index + 1;
      while (end < source.length && /[0-9.,]/.test(source[end])) end += 1;
      nodes.push(mathElement("mn", { key: index }, source.slice(index, end))); index = end; continue;
    }
    if (/[a-zA-Z]/.test(char)) {
      let end = index + 1;
      while (end < source.length && /[a-zA-Z]/.test(source[end])) end += 1;
      nodes.push(mathElement("mi", { key: index }, source.slice(index, end))); index = end; continue;
    }
    nodes.push(/[=+\-*/(){}\[\],.:<>|]/.test(char)
      ? mathElement("mo", { key: index }, char === "*" ? "×" : char)
      : mathElement("mtext", { key: index }, char));
    index += 1;
  }
  return nodes;
}
function MathExpression({ expression, display = false }: { expression: string; display?: boolean }) {
  return mathElement("math", {
    className: display ? "rich-math rich-math-display" : "rich-math",
    display: display ? "block" : "inline",
    "aria-label": expression
  }, mathElement("mrow", null, ...parseMathSequence(expression.replace(/\\left|\\right/g, "").trim())));
}

function InlineContent({ value }: { value: string }) {
  const tokenPattern = /(\\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s<>()]+|\\\([\s\S]+?\\\)|\$[^$\n]+\$|\x60[^\x60\n]+\x60|\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*)/g;
  const parts = value.split(tokenPattern).filter(Boolean);
  return <>{parts.map((part, index) => {
    const markdownLink = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(part);
    if (markdownLink) {
      const href = safeHref(markdownLink[2]);
      return href ? <a key={index} href={href} target="_blank" rel="noopener noreferrer">{markdownLink[1]}</a> : <span key={index}>{part}</span>;
    }
    if (/^https?:\/\//.test(part)) {
      const href = safeHref(part.replace(/[.,!?;:]+$/, ""));
      if (href) return <a key={index} href={href} target="_blank" rel="noopener noreferrer">{part}</a>;
    }
    if ((part.startsWith("\\(") && part.endsWith("\\)")) || (part.startsWith("$") && part.endsWith("$"))) {
      const expression = part.startsWith("$") ? part.slice(1, -1) : part.slice(2, -2);
      return <MathExpression expression={expression} key={index} />;
    }
    if (part.startsWith("\x60") && part.endsWith("\x60")) return <code className="inline-code" key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("~~") && part.endsWith("~~")) return <del key={index}>{part.slice(2, -2)}</del>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    return <span key={index}>{part}</span>;
  })}</>;
}

function CodeBlock({ block }: { block: Extract<MarkdownBlock, { kind: "code" }> }) {
  const [copied, setCopied] = useState(false);
  async function copyCode() {
    try { await navigator.clipboard.writeText(block.code); setCopied(true); window.setTimeout(() => setCopied(false), 1400); }
    catch { setCopied(false); }
  }
  return <div className="rich-code-block">
    <div className="rich-code-header"><span>{block.language || "Code"}</span>
      <button type="button" onClick={() => void copyCode()} aria-label={copied ? "Code copied" : "Copy code"}>
        <OzlindIcon name={copied ? "oz-check" : "oz-copy"} size={14} /><span>{copied ? "Copied" : "Copy code"}</span>
      </button>
    </div><pre><code>{block.code}</code></pre>
  </div>;
}

function FlowchartView({ flowchart }: { flowchart: FlowchartSpec }) {
  const markerId = "oz-flow-arrow-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const width = 480, nodeWidth = 250, nodeHeight = 54, gap = 52;
  const height = 42 + flowchart.nodes.length * (nodeHeight + gap);
  const positions = new Map(flowchart.nodes.map((node, index) => [node.id, { x: (width - nodeWidth) / 2, y: 24 + index * (nodeHeight + gap) }]));
  return <figure className="rich-flowchart">
    {flowchart.title && <figcaption className="rich-chart-title">{flowchart.title}</figcaption>}
    <div className="rich-flowchart-scroll">
      <svg viewBox={"0 0 " + width + " " + height} role="img" aria-label={"Flowchart: " + flowchart.nodes.map((node) => node.label).join(", ")}>
        <defs><marker id={markerId} markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" className="flow-arrow-head" /></marker></defs>
        {flowchart.edges.map((edge, index) => {
          const from = positions.get(edge.from), to = positions.get(edge.to);
          if (!from || !to) return null;
          const x1 = from.x + nodeWidth / 2, y1 = from.y + nodeHeight;
          const x2 = to.x + nodeWidth / 2, y2 = to.y;
          return <g key={index}>
            <path d={"M " + x1 + " " + y1 + " L " + x2 + " " + (y2 - 5)} className="flow-edge" markerEnd={"url(#" + markerId + ")"} />
            {edge.label && <text x={x1 + 12} y={(y1 + y2) / 2} className="flow-edge-label">{edge.label}</text>}
          </g>;
        })}
        {flowchart.nodes.map((node) => {
          const point = positions.get(node.id)!;
          const cx = point.x + nodeWidth / 2, cy = point.y + nodeHeight / 2;
          return <g key={node.id}>
            {node.shape === "decision"
              ? <polygon points={cx + "," + point.y + " " + (point.x + nodeWidth) + "," + cy + " " + cx + "," + (point.y + nodeHeight) + " " + point.x + "," + cy} className="flow-node flow-decision" />
              : <rect x={point.x} y={point.y} width={nodeWidth} height={nodeHeight} rx={node.shape === "process" ? 10 : 27} className={"flow-node flow-" + node.shape} />}
            <text x={cx} y={cy + 4} textAnchor="middle" className="flow-node-label">{node.label.slice(0, 38)}</text>
          </g>;
        })}
      </svg>
    </div>
    <p className="rich-chart-note">Flowchart generated from the steps described in this answer.</p>
  </figure>;
}

function pieSlicePath(start: number, end: number, radius: number): string {
  const point = (angle: number) => ({ x: 160 + radius * Math.cos(angle - Math.PI / 2), y: 150 + radius * Math.sin(angle - Math.PI / 2) });
  const a = point(start), b = point(end);
  return "M 160 150 L " + a.x + " " + a.y + " A " + radius + " " + radius + " 0 " + (end - start > Math.PI ? 1 : 0) + " 1 " + b.x + " " + b.y + " Z";
}
function ChartView({ chart }: { chart: ChartSpec }) {
  const values = chart.data.map((item) => Math.max(0, item.value));
  const max = Math.max(...values, 1);
  const total = values.reduce((sum, value) => sum + value, 0);
  const points = chart.data.map((item, index) => ({ x: chart.data.length === 1 ? 320 : 42 + (index * 556) / (chart.data.length - 1), y: 250 - (Math.max(0, item.value) / max) * 205 }));
  let angle = 0;
  return <figure className="rich-chart" aria-label={chart.title || (chart.type + " chart")}>
    {chart.title && <figcaption className="rich-chart-title">{chart.title}</figcaption>}
    {chart.description && <p className="rich-chart-description">{chart.description}</p>}
    <div className="rich-chart-canvas"><svg viewBox="0 0 640 310" role="img" aria-label={chart.type + " chart showing " + chart.data.map((item) => item.label + ": " + item.value).join(", ")}>
      {chart.type !== "pie" && <>
        {[45, 96, 147, 198, 250].map((y) => <line key={y} x1="36" y1={y} x2="610" y2={y} className="chart-gridline" />)}
        {chart.type === "bar" && chart.data.map((item, index) => {
          const barWidth = Math.min(54, 420 / chart.data.length), x = 42 + (index + .5) * (556 / chart.data.length) - barWidth / 2;
          const barHeight = Math.max(0, item.value) / max * 205;
          return <g key={item.label}><rect x={x} y={250 - barHeight} width={barWidth} height={barHeight} rx="6" className="chart-bar" />
            <text x={x + barWidth / 2} y="278" textAnchor="middle" className="chart-label">{item.label.slice(0, 12)}</text>
            <text x={x + barWidth / 2} y={Math.max(35, 240 - barHeight)} textAnchor="middle" className="chart-value">{item.value}</text></g>;
        })}
        {chart.type === "line" && <><polyline points={points.map((point) => point.x + "," + point.y).join(" ")} className="chart-line" />
          {points.map((point, index) => <g key={chart.data[index].label}><circle cx={point.x} cy={point.y} r="5" className="chart-point" />
            <text x={point.x} y="278" textAnchor="middle" className="chart-label">{chart.data[index].label.slice(0, 12)}</text>
            <text x={point.x} y={Math.max(32, point.y - 12)} textAnchor="middle" className="chart-value">{chart.data[index].value}</text></g>)}</>}
      </>}
      {chart.type === "pie" && total > 0 && chart.data.map((item, index) => {
        const sweep = Math.max(0, item.value) / total * Math.PI * 2, path = pieSlicePath(angle, angle + sweep, 112); angle += sweep;
        return <path key={item.label} d={path} className={"chart-slice chart-slice-" + (index % 6)} />;
      })}
      {chart.type === "pie" && total <= 0 && <text x="160" y="155" textAnchor="middle" className="chart-label">No positive values</text>}
    </svg></div>
    <ul className="rich-chart-legend">{chart.data.map((item, index) => <li key={item.label}><span className={"chart-legend-dot chart-slice-" + (index % 6)} /><span>{item.label}</span><strong>{item.value}</strong></li>)}</ul>
    <p className="rich-chart-note">Chart based on the values in this response.</p>
  </figure>;
}

function renderBlock(block: MarkdownBlock, index: number): ReactNode {
  switch (block.kind) {
    case "heading": {
      const content = <InlineContent value={block.text} />;
      if (block.level <= 1) return <h2 key={index}>{content}</h2>;
      if (block.level === 2) return <h3 key={index}>{content}</h3>;
      return <h4 key={index}>{content}</h4>;
    }
    case "paragraph": return <p key={index}><InlineContent value={block.text} /></p>;
    case "unordered-list": return <ul key={index}>{block.items.map((item, itemIndex) => <li key={itemIndex}><InlineContent value={item} /></li>)}</ul>;
    case "ordered-list": return <ol key={index}>{block.items.map((item, itemIndex) => <li key={itemIndex}><InlineContent value={item} /></li>)}</ol>;
    case "quote": return <blockquote key={index}><InlineContent value={block.text} /></blockquote>;
    case "rule": return <hr key={index} />;
    case "code": return <CodeBlock block={block} key={index} />;
    case "math": return <MathExpression expression={block.expression} display={block.display} key={index} />;
    case "flowchart": return <FlowchartView flowchart={block.flowchart} key={index} />;
    case "chart": return <ChartView chart={block.chart} key={index} />;
    case "table": return <div className="rich-table-wrap" key={index} role="region" aria-label="Response table" tabIndex={0}>
      <table className="rich-table"><thead><tr>{block.headers.map((header, cellIndex) => <th key={cellIndex}><InlineContent value={header} /></th>)}</tr></thead>
        <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}><InlineContent value={cell} /></td>)}</tr>)}</tbody>
      </table>
    </div>;
  }
}
export function RichText({ content }: { content: string }) {
  return <div className="rich-text">{parseMarkdown(content).map(renderBlock)}</div>;
}
