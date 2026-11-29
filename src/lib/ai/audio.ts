/** Validate common container/file signatures; MIME headers alone are user-controlled. */
export function isSupportedAudioSignature(mimeType: string, bytes: Uint8Array): boolean {
  const ascii = (start: number, value: string) =>
    bytes.length >= start + value.length &&
    [...value].every((character, index) => bytes[start + index] === character.charCodeAt(0));

  switch (mimeType.toLowerCase().split(";")[0]) {
    case "audio/wav":
    case "audio/x-wav":
      return bytes.length >= 12 && ascii(0, "RIFF") && ascii(8, "WAVE");
    case "audio/ogg":
      return bytes.length >= 4 && ascii(0, "OggS");
    case "audio/flac":
      return bytes.length >= 4 && ascii(0, "fLaC");
    case "audio/webm":
      return bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
    case "audio/mp4":
      return bytes.length >= 12 && ascii(4, "ftyp");
    case "audio/mpeg":
    case "audio/mp3":
      return bytes.length >= 3 && (ascii(0, "ID3") || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0));
    default:
      return false;
  }
}
