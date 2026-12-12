import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const BG_R = 234; // #EA580C
const BG_G = 88;
const BG_B = 12;

const SQRT1_2 = Math.SQRT1_2;

// Precompute CRC-32 lookup table for spec-compliant PNG chunks
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Buffer {
  const typeBytes = Buffer.from(type, 'ascii');
  const len = data.length;
  const out = Buffer.allocUnsafe(12 + len);
  out.writeUInt32BE(len, 0);
  typeBytes.copy(out, 4);
  if (len > 0) {
    Buffer.from(data.buffer, data.byteOffset, data.byteLength).copy(out, 8);
  }
  const crc = crc32(out.subarray(4, 8 + len));
  out.writeUInt32BE(crc, 8 + len);
  return out;
}

export function encodeRgbaPng(width: number, height: number, rgba: Uint8Array): Buffer {
  const stride = width * 4;
  const raw = Buffer.allocUnsafe((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type 0 (None)
    const srcStart = y * stride;
    raw.set(rgba.subarray(srcStart, srcStart + stride), rowStart + 1);
  }

  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const idat = zlib.deflateSync(raw, { level: 9 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', new Uint8Array(0)),
  ]);
}

function inRoundedRect(
  x: number,
  y: number,
  rx0: number,
  ry0: number,
  w: number,
  h: number,
  r: number
): boolean {
  if (x < rx0 || x > rx0 + w || y < ry0 || y > ry0 + h) return false;
  const cx = x < rx0 + r ? rx0 + r : x > rx0 + w - r ? rx0 + w - r : x;
  const cy = y < ry0 + r ? ry0 + r : y > ry0 + h - r ? ry0 + h - r : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

const CROWN_POLY: ReadonlyArray<readonly [number, number]> = [
  [-60, -116],
  [-70, -164],
  [-26, -136],
  [0, -180],
  [26, -136],
  [70, -164],
  [60, -116],
];

function inCrownPolygon(x: number, y: number): boolean {
  if (x < -70 || x > 70 || y < -180 || y > -116) return false;
  let inside = false;
  for (let i = 0, j = CROWN_POLY.length - 1; i < CROWN_POLY.length; j = i++) {
    const xi = CROWN_POLY[i][0];
    const yi = CROWN_POLY[i][1];
    const xj = CROWN_POLY[j][0];
    const yj = CROWN_POLY[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Tests whether (x, y) lies on a 90-degree mitered checkmark A -> B -> C with butt caps.
 */
function inRightAngleCheckmark(
  x: number,
  y: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  strokeWidth: number
): boolean {
  const hw = strokeWidth * 0.5;

  // Arm 1: A -> B (direction (+1, +1)/sqrt(2), extend by hw past B for exact 90-deg miter)
  const ux1 = (bx - ax);
  const uy1 = (by - ay);
  const len1 = Math.hypot(ux1, uy1);
  const dx1 = ux1 / len1;
  const dy1 = uy1 / len1;
  const px1 = x - ax;
  const py1 = y - ay;
  const along1 = px1 * dx1 + py1 * dy1;
  const perp1 = Math.abs(px1 * -dy1 + py1 * dx1);
  if (along1 >= 0 && along1 <= len1 + hw && perp1 <= hw) return true;

  // Arm 2: B -> C (start at -hw before B for exact 90-deg miter)
  const ux2 = (cx - bx);
  const uy2 = (cy - by);
  const len2 = Math.hypot(ux2, uy2);
  const dx2 = ux2 / len2;
  const dy2 = uy2 / len2;
  const px2 = x - bx;
  const py2 = y - by;
  const along2 = px2 * dx2 + py2 * dy2;
  const perp2 = Math.abs(px2 * -dy2 + py2 * dx2);
  if (along2 >= -hw && along2 <= len2 && perp2 <= hw) return true;

  return false;
}

function inStrokeBox(
  x: number,
  y: number,
  bx: number,
  by: number,
  w: number,
  h: number,
  strokeWidth: number
): boolean {
  const hw = strokeWidth * 0.5;
  const inOuter = x >= bx - hw && x <= bx + w + hw && y >= by - hw && y <= by + h + hw;
  if (!inOuter) return false;
  const inInner = x > bx + hw && x < bx + w - hw && y > by + hw && y < by + h - hw;
  return !inInner;
}

/**
 * Exact 512x512 vector evaluation matching <ZimamIcon /> in src/components/BrandIcons.tsx.
 * Returns true if the subpixel at (wx, wy) is pure #FFFFFF, false if #EA580C.
 */
export function isZimamWhiteAt(wx: number, wy: number): boolean {
  // 1. 5 Detached Bottom-Left White Pixel Squares in root SVG space
  if (
    (wx >= 84 && wx <= 116 && wy >= 330 && wy <= 362) ||
    (wx >= 138 && wx <= 164 && wy >= 350 && wy <= 376) ||
    (wx >= 180 && wx <= 204 && wy >= 396 && wy <= 420) ||
    (wx >= 130 && wx <= 148 && wy >= 404 && wy <= 422) ||
    (wx >= 94 && wx <= 108 && wy >= 422 && wy <= 436)
  ) {
    return true;
  }

  // Inverse of transform="translate(282, 232) rotate(45)"
  const dx = wx - 282;
  const dy = wy - 232;
  const lx = (dx + dy) * SQRT1_2;
  const ly = (dy - dx) * SQRT1_2;

  // Quick outer bound rejection
  if (lx < -106 || lx > 106 || ly < -181 || ly > 134) {
    return false;
  }

  // 2. Crown clip (top-most, y in [-180, -116])
  if (inCrownPolygon(lx, ly)) {
    return true;
  }

  // 3. Rounded White Strap Bar with 7px #EA580C stroke border
  // Outer stroke region is orange gap; inner core is white
  if (inRoundedRect(lx, ly, -71.5, -115.5, 143, 29, 14.5)) {
    return inRoundedRect(lx, ly, -64.5, -108.5, 129, 15, 7.5);
  }

  // 4. Open Outer White Frame (strokeWidth=14, square caps)
  if (
    (lx >= -105 && lx <= -65 && ly >= -113 && ly <= -99) ||
    (lx >= -105 && lx <= -91 && ly >= -113 && ly <= 81) ||
    (lx >= 65 && lx <= 105 && ly >= -113 && ly <= -99) ||
    (lx >= 91 && lx <= 105 && ly >= -113 && ly <= 133) ||
    (lx >= 3 && lx <= 105 && ly >= 119 && ly <= 133)
  ) {
    return true;
  }

  // 5. Solid White Clipboard Body with 2 bottom-left notches & orange checklist cutouts
  if (lx >= -78 && lx <= 78 && ly >= -86 && ly <= 106) {
    // Bottom notches (#EA580C cutouts)
    if (ly > 84 && ((lx >= -42 && lx <= -18) || (lx >= 16 && lx <= 40))) {
      return false;
    }

    // Top row: standalone checkmark + 2 roster lines
    if (
      inRightAngleCheckmark(lx, ly, -56, -51, -44, -39, -20, -63, 10.5) ||
      (lx >= -6 && lx <= 60 && ly >= -60 && ly <= -51) ||
      (lx >= -6 && lx <= 42 && ly >= -43 && ly <= -34)
    ) {
      return false;
    }

    // Middle row: boxed checkmark + 2 roster lines
    if (
      inStrokeBox(lx, ly, -57, -19, 30, 30, 5.5) ||
      inRightAngleCheckmark(lx, ly, -50, -5, -41, 4, -18, -19, 7.5) ||
      (lx >= -6 && lx <= 60 && ly >= -13 && ly <= -4) ||
      (lx >= -6 && lx <= 44 && ly >= 4 && ly <= 13)
    ) {
      return false;
    }

    // Bottom row: boxed checkmark + 2 roster lines
    if (
      inStrokeBox(lx, ly, -57, 28, 30, 30, 5.5) ||
      inRightAngleCheckmark(lx, ly, -50, 42, -41, 51, -18, 28, 7.5) ||
      (lx >= -6 && lx <= 60 && ly >= 34 && ly <= 43) ||
      (lx >= -6 && lx <= 40 && ly >= 51 && ly <= 60)
    ) {
      return false;
    }

    return true;
  }

  return false;
}

/**
 * Renders the Zimam icon to an anti-aliased RGBA pixel buffer using 4x4 subpixel supersampling.
 */
export function renderZimamIconPng(size: number): Buffer {
  const rgba = new Uint8Array(size * size * 4);
  const scale = 512 / size;
  const subStep = 0.25;
  const subOffset = 0.125;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let whiteHits = 0;
      for (let sy = 0; sy < 4; sy++) {
        const wy = (py + subOffset + sy * subStep) * scale;
        for (let sx = 0; sx < 4; sx++) {
          const wx = (px + subOffset + sx * subStep) * scale;
          if (isZimamWhiteAt(wx, wy)) {
            whiteHits++;
          }
        }
      }

      const idx = (py * size + px) * 4;
      if (whiteHits === 0) {
        rgba[idx] = BG_R;
        rgba[idx + 1] = BG_G;
        rgba[idx + 2] = BG_B;
        rgba[idx + 3] = 255;
      } else if (whiteHits === 16) {
        rgba[idx] = 255;
        rgba[idx + 1] = 255;
        rgba[idx + 2] = 255;
        rgba[idx + 3] = 255;
      } else {
        const t = whiteHits / 16;
        rgba[idx] = Math.round(BG_R + (255 - BG_R) * t);
        rgba[idx + 1] = Math.round(BG_G + (255 - BG_G) * t);
        rgba[idx + 2] = Math.round(BG_B + (255 - BG_B) * t);
        rgba[idx + 3] = 255;
      }
    }
  }

  return encodeRgbaPng(size, size, rgba);
}

export function ensureStaticZimamPngIcons(publicDir: string): void {
  fs.mkdirSync(publicDir, { recursive: true });
  for (const size of [192, 512] as const) {
    const outPath = path.join(publicDir, `icon-${size}.png`);
    const pngBuffer = renderZimamIconPng(size);
    fs.writeFileSync(outPath, pngBuffer);
  }
}
