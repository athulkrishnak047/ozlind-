import { describe, expect, it } from "vitest";
import { isSupportedAudioSignature } from "./audio";

describe("audio signature validation", () => {
  it("accepts matching WAV, OGG, FLAC, WebM, MP4 and MP3 headers", () => {
    expect(isSupportedAudioSignature("audio/wav", new TextEncoder().encode("RIFF0000WAVE"))).toBe(true);
    expect(isSupportedAudioSignature("audio/ogg", new TextEncoder().encode("OggSdata"))).toBe(true);
    expect(isSupportedAudioSignature("audio/flac", new TextEncoder().encode("fLaCdata"))).toBe(true);
    expect(isSupportedAudioSignature("audio/webm", new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBe(true);
    expect(isSupportedAudioSignature("audio/mp4", new TextEncoder().encode("0000ftypisom"))).toBe(true);
    expect(isSupportedAudioSignature("audio/mpeg", new TextEncoder().encode("ID3data"))).toBe(true);
  });

  it("rejects spoofed MIME types and truncated headers", () => {
    expect(isSupportedAudioSignature("audio/wav", new TextEncoder().encode("not audio"))).toBe(false);
    expect(isSupportedAudioSignature("audio/webm", new Uint8Array([0x1a, 0x45]))).toBe(false);
    expect(isSupportedAudioSignature("audio/unknown", new Uint8Array([1, 2, 3]))).toBe(false);
  });
});
