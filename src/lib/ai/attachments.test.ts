import { describe, expect, it } from "vitest";
import { isSupportedAttachmentSignature, resolveSupportedAttachmentType } from "./attachments";

describe("resolveSupportedAttachmentType", () => {
  it("uses the file extension when Android reports a generic MIME type", () => {
    expect(resolveSupportedAttachmentType("notes.PDF", "application/octet-stream")).toBe("application/pdf");
    expect(resolveSupportedAttachmentType("photo.jpg", "binary/octet-stream")).toBe("image/jpeg");
    expect(resolveSupportedAttachmentType("clip.webm", "")).toBe("video/webm");
  });

  it("normalizes common browser MIME aliases and parameters", () => {
    expect(resolveSupportedAttachmentType("document.bin", "application/x-pdf")).toBe("application/pdf");
    expect(resolveSupportedAttachmentType("photo.bin", "image/jpg; charset=binary")).toBe("image/jpeg");
  });

  it("rejects unsupported MIME types and unknown generic extensions", () => {
    expect(resolveSupportedAttachmentType("photo.gif", "application/octet-stream")).toBeNull();
    expect(resolveSupportedAttachmentType("photo.png", "image/gif")).toBeNull();
  });
});

describe("isSupportedAttachmentSignature", () => {
  it("accepts valid PDF, PNG, JPEG and WebP signatures", () => {
    expect(isSupportedAttachmentSignature("application/pdf", new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe(true);
    expect(isSupportedAttachmentSignature("image/png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
    expect(isSupportedAttachmentSignature("image/jpeg", new Uint8Array([0xff, 0xd8, 0xff]))).toBe(true);
    expect(isSupportedAttachmentSignature("image/webp", new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe(true);
    expect(isSupportedAttachmentSignature("video/mp4", new Uint8Array([0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]))).toBe(true);
    expect(isSupportedAttachmentSignature("video/webm", new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBe(true);
  });

  it("rejects mismatched MIME types and truncated signatures", () => {
    expect(isSupportedAttachmentSignature("image/png", new Uint8Array([0xff, 0xd8, 0xff]))).toBe(false);
    expect(isSupportedAttachmentSignature("application/pdf", new Uint8Array([0x25, 0x50]))).toBe(false);
    expect(isSupportedAttachmentSignature("image/gif", new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBe(false);
    expect(isSupportedAttachmentSignature("video/mp4", new Uint8Array([0x00, 0x00, 0x00, 0x00]))).toBe(false);
  });
});
