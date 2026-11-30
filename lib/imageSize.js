// Reads width/height of a stored photo (data URL) without any extra library.
// Facebook shows the preview image reliably on the FIRST share when og:image
// width/height are provided.
export function dataUrlSize(dataUrl) {
  try {
    const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(dataUrl || '');
    if (!m) return null;
    // only the first bytes are needed for PNG/WEBP; JPEG needs to scan markers
    const buf = Buffer.from(m[2], 'base64');

    if (m[1] === 'png') {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }

    if (m[1] === 'webp') {
      const fmt = buf.toString('ascii', 12, 16);
      if (fmt === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      if (fmt === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      if (fmt === 'VP8L') {
        const b = buf.readUInt32LE(21);
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
      }
      return null;
    }

    // JPEG: walk the segments until a Start-Of-Frame marker
    let i = 2;
    while (i < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
    return null;
  } catch {
    return null;
  }
}
