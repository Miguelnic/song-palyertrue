export interface ParsedTags {
  title?: string;
  artist?: string;
  album?: string;
  pictureUrl?: string;
  pictureBlob?: Blob;
}

function decodeBytes(bytes: Uint8Array, encoding: number): string {
  try {
    if (encoding === 1 || encoding === 2) {
      return new TextDecoder(encoding === 1 ? 'utf-16' : 'utf-16be')
        .decode(bytes)
        .replace(/\u0000+$/g, '');
    }
    if (encoding === 3) {
      return new TextDecoder('utf-8').decode(bytes).replace(/\u0000+$/g, '');
    }
    // ISO-8859-1
    return new TextDecoder('iso-8859-1').decode(bytes).replace(/\u0000+$/g, '');
  } catch {
    return '';
  }
}

function readSyncSafeInt(view: DataView, offset: number): number {
  return (
    (view.getUint8(offset) << 21) |
    (view.getUint8(offset + 1) << 14) |
    (view.getUint8(offset + 2) << 7) |
    view.getUint8(offset + 3)
  );
}

function readInt(view: DataView, offset: number): number {
  return view.getUint32(offset);
}

/**
 * Reads ID3v2 tags (title/artist/album/picture) from the first ~2 MB of an
 * MP3 file, entirely in the browser. Returns null when no tags are found.
 */
export async function parseId3(file: File): Promise<ParsedTags | null> {
  try {
    const headerBuf = await file.slice(0, 10).arrayBuffer();
    const headerView = new DataView(headerBuf);
    if (
      headerView.getUint8(0) !== 0x49 ||
      headerView.getUint8(1) !== 0x44 ||
      headerView.getUint8(2) !== 0x33
    ) {
      return null; // no "ID3" magic
    }
    const majorVersion = headerView.getUint8(3);
    const tagSize = readSyncSafeInt(headerView, 6);
    const bodySize = Math.min(tagSize + 10, 2 * 1024 * 1024);
    const buf = await file.slice(0, bodySize).arrayBuffer();
    const view = new DataView(buf);
    const bytes = new Uint8Array(buf);

    let offset = 10;
    const result: ParsedTags = {};
    // ID3v2.3+ may have an extended header to skip
    if (majorVersion >= 3 && (headerView.getUint8(5) & 0x40) !== 0) {
      offset += readInt(view, 10) + 4;
    }

    const frameHeaderSize = majorVersion === 2 ? 6 : 10;
    const idLength = majorVersion === 2 ? 3 : 4;

    while (offset + frameHeaderSize <= bytes.length) {
      let frameId = '';
      for (let i = 0; i < idLength; i++) {
        frameId += String.fromCharCode(bytes[offset + i]);
      }
      if (!/^[A-Z0-9]{3,4}$/.test(frameId)) break;

      let frameSize: number;
      if (majorVersion === 2) {
        frameSize =
          (bytes[offset + 3] << 16) | (bytes[offset + 4] << 8) | bytes[offset + 5];
      } else if (majorVersion === 4) {
        frameSize = readSyncSafeInt(view, offset + 4);
      } else {
        frameSize = readInt(view, offset + 4);
      }
      if (frameSize <= 0 || offset + frameHeaderSize + frameSize > bytes.length) break;

      const dataStart = offset + frameHeaderSize;
      const data = bytes.subarray(dataStart, dataStart + frameSize);

      if (frameId === 'TIT2' || frameId === 'TT2') {
        result.title = decodeBytes(data.subarray(1), data[0]).trim();
      } else if (frameId === 'TPE1' || frameId === 'TP1') {
        result.artist = decodeBytes(data.subarray(1), data[0]).trim();
      } else if (frameId === 'TALB' || frameId === 'TAL') {
        result.album = decodeBytes(data.subarray(1), data[0]).trim();
      } else if ((frameId === 'APIC' || frameId === 'PIC') && !result.pictureBlob) {
        const parsed = parsePictureFrame(data, frameId === 'PIC');
        if (parsed) {
          result.pictureBlob = parsed;
          result.pictureUrl = URL.createObjectURL(parsed);
        }
      }

      offset = dataStart + frameSize;
    }

    return result;
  } catch {
    return null;
  }
}

function parsePictureFrame(data: Uint8Array, v2: boolean): Blob | null {
  try {
    let pos = 1; // encoding byte
    let mime = 'image/jpeg';
    if (v2) {
      // 3-char image format, e.g. "JPG"/"PNG"
      const fmt = String.fromCharCode(data[pos], data[pos + 1], data[pos + 2]).toLowerCase();
      mime = fmt === 'png' ? 'image/png' : 'image/jpeg';
      pos += 3;
    } else {
      const mimeStart = pos;
      while (pos < data.length && data[pos] !== 0) pos++;
      const m = new TextDecoder('iso-8859-1').decode(data.subarray(mimeStart, pos));
      if (m) mime = m.startsWith('image/') ? m : `image/${m.toLowerCase()}`;
      pos++; // null separator
    }
    pos++; // picture type byte

    // skip description (encoding-dependent terminator)
    const encoding = data[0];
    if (encoding === 1 || encoding === 2) {
      while (pos + 1 < data.length && !(data[pos] === 0 && data[pos + 1] === 0)) pos += 2;
      pos += 2;
    } else {
      while (pos < data.length && data[pos] !== 0) pos++;
      pos++;
    }

    const imgData = data.subarray(pos);
    if (imgData.length < 16) return null;
    return new Blob([imgData], { type: mime });
  } catch {
    return null;
  }
}

/** Extracts two dominant colors from an image for ambient background glow. */
export async function extractPalette(url: string): Promise<[string, string]> {
  const fallback: [string, string] = ['#1c1f26', '#25202c'];
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const size = 24;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return fallback;
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    // simple two-bucket split: brighter half vs darker half average
    let r1 = 0, g1 = 0, b1 = 0, n1 = 0;
    let r2 = 0, g2 = 0, b2 = 0, n2 = 0;
    let maxLum = 0;
    const px = size * size;
    for (let i = 0; i < px; i++) {
      const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      maxLum = Math.max(maxLum, lum);
      if (lum > 110) {
        r1 += r; g1 += g; b1 += b; n1++;
      } else {
        r2 += r; g2 += g; b2 += b; n2++;
      }
    }
    if (n1 === 0 && n2 === 0) return fallback;
    const hex = (r: number, g: number, b: number, n: number, fb: string) =>
      n === 0 ? fb : `#${[r, g, b].map((c) => Math.round(c / n).toString(16).padStart(2, '0')).join('')}`;
    const darkFallback = n1 > 0 ? fallback[0] : fallback[1];
    const c1 = hex(r1, g1, b1, n1, fallback[0]);
    const c2 = hex(r2, g2, b2, n2, darkFallback);
    void maxLum;
    return [c1, c2];
  } catch {
    return fallback;
  }
}
