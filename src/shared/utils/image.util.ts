function sniffImageMimeType(content: Buffer): string | null {
  if (
    content.length >= 3 &&
    content[0] === 0xff &&
    content[1] === 0xd8 &&
    content[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    content.length >= 8 &&
    content
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png";
  }
  if (
    content.length >= 6 &&
    ["GIF87a", "GIF89a"].includes(content.subarray(0, 6).toString("ascii"))
  ) {
    return "image/gif";
  }
  if (content.length >= 2 && content[0] === 0x42 && content[1] === 0x4d) {
    return "image/bmp";
  }
  if (
    content.length >= 12 &&
    content.subarray(0, 4).toString("ascii") === "RIFF" &&
    content.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (
    content.length >= 4 &&
    ((content[0] === 0x49 &&
      content[1] === 0x49 &&
      content[2] === 0x2a &&
      content[3] === 0x00) ||
      (content[0] === 0x4d &&
        content[1] === 0x4d &&
        content[2] === 0x00 &&
        content[3] === 0x2a))
  ) {
    return "image/tiff";
  }
  return null;
}

export function imageBufferToDataUrl(content: Buffer): string | null {
  const mimeType = sniffImageMimeType(content);
  if (!mimeType) {
    return null;
  }
  return `data:${mimeType};base64,${content.toString("base64")}`;
}
