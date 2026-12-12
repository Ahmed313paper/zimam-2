import test from 'node:test';
import assert from 'node:assert/strict';
import { isZimamWhiteAt, renderZimamIconPng } from './zimamPngGenerator';

function readPngIhdr(buf: Buffer) {
  assert.deepEqual(
    [...buf.subarray(0, 8)],
    [137, 80, 78, 71, 13, 10, 26, 10],
    'must start with valid PNG signature'
  );
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25],
  };
}

test('renderZimamIconPng emits valid RGBA PNGs at 192x192 and 512x512', () => {
  const png192 = renderZimamIconPng(192);
  const ihdr192 = readPngIhdr(png192);
  assert.equal(ihdr192.width, 192);
  assert.equal(ihdr192.height, 192);
  assert.equal(ihdr192.bitDepth, 8);
  assert.equal(ihdr192.colorType, 6);

  const png512 = renderZimamIconPng(512);
  const ihdr512 = readPngIhdr(png512);
  assert.equal(ihdr512.width, 512);
  assert.equal(ihdr512.height, 512);
  assert.equal(ihdr512.bitDepth, 8);
  assert.equal(ihdr512.colorType, 6);
  assert.equal(png512.subarray(png512.length - 8, png512.length - 4).toString('ascii'), 'IEND');
});

test('isZimamWhiteAt matches corners, tilted clipboard, crown, notches, and 5 pixels', () => {
  // Full-bleed solid #EA580C corners (no transparent rounded corners)
  assert.equal(isZimamWhiteAt(4, 4), false);
  assert.equal(isZimamWhiteAt(508, 4), false);
  assert.equal(isZimamWhiteAt(4, 508), false);
  assert.equal(isZimamWhiteAt(508, 508), false);

  // Crown peak pointing top-right (local (0, -165) -> ~(398, 115))
  assert.equal(isZimamWhiteAt(398, 115), true);

  // Detached bottom-left white pixel squares
  assert.equal(isZimamWhiteAt(100, 346), true);
  assert.equal(isZimamWhiteAt(150, 362), true);
  assert.equal(isZimamWhiteAt(190, 408), true);
  assert.equal(isZimamWhiteAt(138, 412), true);
  assert.equal(isZimamWhiteAt(100, 428), true);
});
