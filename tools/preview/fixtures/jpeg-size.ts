// Reads a JPEG's pixel size from its start-of-frame marker, so image fixtures never carry
// hand-typed dimensions that drift from the files.

const SOI = 0xd8;
const START_OF_FRAME = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
const STANDALONE = new Set([0x01, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7]);

export interface Size {
  width: number;
  height: number;
}

export function jpegSize(bytes: Uint8Array, name = 'image'): Size {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== SOI) throw new Error(`${name} is not a JPEG file`);

  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error(`${name} has a broken JPEG marker at byte ${offset}`);
    const marker = bytes[offset + 1] ?? 0;
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    if (STANDALONE.has(marker)) {
      offset += 2;
      continue;
    }
    const length = view.getUint16(offset + 2);
    if (START_OF_FRAME.has(marker)) {
      if (offset + 9 > bytes.length) break;
      return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
    }
    offset += 2 + length;
  }
  throw new Error(`${name} has no JPEG frame header`);
}
