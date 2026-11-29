import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const alt = "Ozlind — Think clearly. Build boldly.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "linear-gradient(135deg, #070707 0%, #101014 58%, #191327 100%)",
        color: "#ffffff",
        padding: "72px 84px",
        fontFamily: "Arial, sans-serif"
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 42, fontWeight: 700, letterSpacing: "-2px" }}>
        <div style={{ width: 54, height: 54, display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid #55505f", borderRadius: 17, fontSize: 31, color: "#d4c8ff" }}>o</div>
        <div style={{ display: "flex" }}>ozlind<span style={{ color: "#b8a4ff" }}>.</span></div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", fontSize: 20, color: "#c4b5fd", letterSpacing: "5px" }}>A THOUGHTFUL AI WORKSPACE</div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 76, lineHeight: 1.05, letterSpacing: "-4px", fontWeight: 700 }}>
          <span>Think clearly.</span>
          <span style={{ color: "#c4b5fd" }}>Build boldly.</span>
        </div>
        <div style={{ display: "flex", fontSize: 25, color: "#b5b1bf" }}>One considered space for conversations, research and creation.</div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", color: "#8b8795", fontSize: 18 }}>
        <span>GEMINI + GROQ POWERED</span>
        <span>ozlind</span>
      </div>
    </div>,
    size
  );
}
