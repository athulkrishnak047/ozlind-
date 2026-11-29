export const SUPPORTED_ATTACHMENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/webm"
] as const;

export type SupportedAttachmentType = typeof SUPPORTED_ATTACHMENT_TYPES[number];

const EXTENSION_TYPES: Record<string, SupportedAttachmentType> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
  webm: "video/webm"
};

const MIME_ALIASES: Record<string, SupportedAttachmentType> = {
  "application/x-pdf": "application/pdf",
  "image/jpg": "image/jpeg"
};

const GENERIC_MIME_TYPES = new Set([
  "",
  "application/octet-stream",
  "binary/octet-stream",
  "application/x-download"
]);

/**
 * Resolve a supported upload MIME type without trusting a generic browser type.
 * The server still verifies the file signature before sending it to a provider.
 */
export function resolveSupportedAttachmentType(
  fileName: string,
  declaredMimeType: string
): SupportedAttachmentType | null {
  const declared = declaredMimeType.trim().toLowerCase().split(";")[0].trim();
  const normalized = MIME_ALIASES[declared] ?? declared;
  if ((SUPPORTED_ATTACHMENT_TYPES as readonly string[]).includes(normalized)) {
    return normalized as SupportedAttachmentType;
  }
  if (!GENERIC_MIME_TYPES.has(declared)) return null;

  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  return EXTENSION_TYPES[extension] ?? null;
}

export function isSupportedAttachmentSignature(
  mimeType: string,
  bytes: Uint8Array
): mimeType is SupportedAttachmentType {
  if (mimeType === "application/pdf") {
    return bytes.length >= 5 &&
      bytes[0] === 0x25 && bytes[1] === 0x50 &&
      bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d;
  }

  if (mimeType === "image/png") {
    return bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 &&
      bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a &&
      bytes[6] === 0x1a && bytes[7] === 0x0a;
  }

  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (mimeType === "image/webp") {
    return bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 &&
      bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 &&
      bytes[10] === 0x42 && bytes[11] === 0x50;
  }

  if (mimeType === "video/mp4") {
    return bytes.length >= 12 &&
      bytes[4] === 0x66 && bytes[5] === 0x74 &&
      bytes[6] === 0x79 && bytes[7] === 0x70;
  }

  if (mimeType === "video/webm") {
    return bytes.length >= 4 &&
      bytes[0] === 0x1a && bytes[1] === 0x45 &&
      bytes[2] === 0xdf && bytes[3] === 0xa3;
  }

  return false;
}
