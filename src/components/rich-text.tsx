"use client";

import { useState, type ReactNode } from "react";
import { parseMarkdown, type ChartSpec, type MarkdownBlock } from "@/lib/markdown";
import { OzlindIcon } from "./ozlind-icon";

function safeHref(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function InlineContent({ value }: { value: string }) {
  const tokenPattern = /(\\[[^\\]]+\\]\\(https?:\\/\\/[^)\\s]+\\)|https?:\\/\\/[^\\s<>()]+|`[^`\\n]+`|\\*\\*[^*\\n]+\\*\\*|~~[^~\\n]+~~|\\*[^*\\n]+\\*)/g;
  const parts = value.split(tokenPattern).filter(Boolean);
  return <>{parts.map((part, index) => {
    const markdownLink = /^\\[([^\\]]+)\\]\\((https?:\\/\\/[^)\\s]+)\\)$/.exec(part);
    if (markdownLink) {
      const href = safeHref(markdownLink[2]);
      return href ? <a key={index} href={href} target="_blank" rel="noopener noreferrer">{markdownLink[1]}</a> : <span key={index}>{part}</span>;
    }
    if (/^https?:\\/\\//.test(part)) {
      const href = safeHref(part.replace(/[.,!?;:]+$/, ""));
      if (href) return <a key={index} href={href} target="_blank" rel="noopener noreferrer">{part}</a>;
    }
    if (part.startsWith("`") && part.endsWith("`")) return <code className="inline-code" key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("~~") && part.endsWith("~~")) return <del key={index}>{part.slice(2, -2)}</del>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    return <span key={index}>{part}</span>;
  })}</>;
}

function CodeBlock({ block }: { block: Extract<MarkdownBlock, { kind: "code" }> }) {
  const [copied, setCopied] = useState(false);
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(block.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch { setCopied(false); }
  }
  return <div className="rich-code-block">
    <div className="rich-code-header">
      <span>{block.language || "Code"}</span>
      <button type="button" onClick={() => void copyCode()} aria-label={copied ? "Code copied" : "Copy code"}>
        <OzlindIcon name={copied ? "oz-check" : "oz-copy"} size={14} />
        <span>{copied ? "Copied" : "Copy code"}</span>
      </button>
    </div>
    <pre><code>{block.code}</code></pre>
  </div>;
}

function pieSlicePath(start: number, end: number, radius: number): string {
  const point = (angle: number) => ({
    x: 160 + radius * Math.cos(angle - Math.PI / 2),
    y: 150 + radius * Math.sin(angle - Math.PI / 2)
  });
  const a = point(start), b = point(end);
  const largeArc = end - start > Math.PI ? 1 : 0;
  return `M 160 150 L ${a.x} ${a.y} A ${radius} ${radius} 0 ${largeArc} 1 ${b.x} ${b.y} Z`;
}

function ChartView({ chart }: { chart: ChartSpec }) {
  const values = chart.data.map((item) => Math.max(0, item.value));
  const max = Math.max(...values, 1);
  const total = values.reduce((sum, value) => sum + value, 0);
  const points = chart.data.map((item, index) => ({
    x: chart.data.length === 1 ? 320 : 42 + (index * 556) / (chart.data.length - 1),
    y: 250 - (Math.max(0, item.value) / max) * 205
  }));
  let angle = 0;
  return <figure className="rich-chart" aria-label={chart.title || `${chart.type} chart`}>
    {chart.title && <figcaption className="rich-chart-title">{chart.title}</figcaption>}
    {chart.description && <p className="rich-chart-description">{chart.description}</p>}
    <div className="rich-chart-canvas">
      <svg viewBox="0 0 640 310" role="img" aria-label={`${chart.type} chart showing ${chart.data.map((item) => `${item.label}: ${item.value}`).join(", ")}`}>
        {chart.type !== "pie" && <>
          {[45, 96, 147, 198, 250].map((y) => <line key={y} x1="36" y1={y} x2="610" y2={y} className="chart-gridline" />)}
          {chart.type === "bar" && chart.data.map((item, index) => {
            const width = Math.min(54, 420 / chart.data.length);
            const x = 42 + (index + 0.5) * (556 / chart.data.length) - width / 2;
            const height = (Math.max(0, item.value) / max) * 205;
            return <g key={item.label}>
              <rect x={x} y={250 - height} width={width} height={height} rx="6" className="chart-bar" />
              <text x={x + width / 2} y="278" textAnchor="middle" className="chart-label">{item.label.slice(0, 12)}</text>
              <text x={x + width / 2} y={Math.max(35, 240 - height)} textAnchor="middle" className="chart-value">{item.value}</text>
            </g>;
          })}
          {chart.type === "line" && <>
            <polyline points={points.map((point) => `${point.x},${point.y}`).join(" ")} className="chart-line" />
            {points.map((point, index) => <g key={chart.data[index].label}>
              <circle cx={point.x} cy={point.y} r="5" className="chart-point" />
              <text x={point.x} y="278" textAnchor="middle" className="chart-label">{chart.data[index].label.slice(0, 12)}</text>
              <text x={point.x} y={Math.max(32, point.y - 12)} textAnchor="middle" className="chart-value">{chart.data[index].value}</text>
            </g>)}
          </>}
        </>}
        {chart.type === "pie" && total > 0 && chart.data.map((item, index) => {
          const sweep = (Math.max(0, item.value) / total) * Math.PI * 2;
          const path = pieSlicePath(angle, angle + sweep, 112);
          angle += sweep;
          return <path key={item.label} d={path} className={`chart-slice chart-slice-${index % 6}`} />;
        })}
        {chart.type === "pie" && total <= 0 && <text x="160" y="155" textAnchor="middle" className="chart-label">No positive values</text>}
      </svg>
    </div>
    <ul className="rich-chart-legend">
      {chart.data.map((item, index) => <li key={item.label}>
        <span className={`chart-legend-dot chart-slice-${index % 6}`} />
        <span>{item.label}</span><strong>{item.value}</strong>
      </li>)}
    </ul>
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
    case "chart": return <ChartView chart={block.chart} key={index} />;
    case "table": return <div className="rich-table-wrap" key={index} role="region" aria-label="Response table" tabIndex={0}>
      <table className="rich-table">
        <thead><tr>{block.headers.map((header, cellIndex) => <th key={cellIndex}><InlineContent value={header} /></th>)}</tr></thead>
        <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}><InlineContent value={cell} /></td>)}</tr>)}</tbody>
      </table>
    </div>;
  }
}

export function RichText({ content }: { content: string }) {
  return <div className="rich-text">{parseMarkdown(content).map(renderBlock)}</div>;
}
