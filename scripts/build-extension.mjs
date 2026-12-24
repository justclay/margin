import { mkdir, copyFile, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { crc32 } from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "extension", "dist");

await mkdir(path.join(out, "icons"), { recursive: true });

await esbuild.build({
  entryPoints: {
    background: path.join(root, "extension/src/background.ts"),
    content: path.join(root, "extension/src/content.ts"),
    popup: path.join(root, "extension/src/popup.ts"),
  },
  bundle: true,
  format: "esm",
  target: "chrome120",
  outdir: out,
  logLevel: "info",
});

for (const file of ["manifest.json", "popup.html", "popup.css", "content.css"]) {
  await copyFile(path.join(root, "extension", file), path.join(out, file));
}

for (const size of [16, 48, 128]) {
  await writeFile(path.join(out, "icons", `icon${size}.png`), pngIcon(size));
}

const manifest = JSON.parse(await readFile(path.join(out, "manifest.json"), "utf8"));
if (manifest.manifest_version !== 3) {
  throw new Error("The extension manifest must be version 3.");
}

console.log(`Wrote unpacked extension to ${out}`);

function pngIcon(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const i = row + 1 + x * 4;
      const paper =
        x > size * 0.18 && x < size * 0.78 && y > size * 0.12 && y < size * 0.88;
      const line =
        paper &&
        x > size * 0.3 &&
        x < size * 0.68 &&
        (near(y, size * 0.34, size) ||
          near(y, size * 0.5, size) ||
          near(y, size * 0.66, size));
      raw[i] = line ? 0x9c : paper ? 0xfb : 0xf7;
      raw[i + 1] = line ? 0x5b : paper ? 0xf8 : 0xf3;
      raw[i + 2] = line ? 0x4b : paper ? 0xf2 : 0xea;
      raw[i + 3] = 255;
    }
  }
  return encodePng(size, size, raw);
}

function near(value, target, size) {
  return Math.abs(value - target) <= Math.max(1, size / 32);
}

function encodePng(width, height, raw) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const compressed = deflate(raw);
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])) >>> 0, 0);
  return Buffer.concat([length, typeBuf, data, crc]);
}

function deflate(data) {
  // Uncompressed zlib stream: deflate stored blocks, enough for tiny icons.
  const blocks = [];
  const max = 65535;
  for (let offset = 0; offset < data.length; offset += max) {
    const slice = data.subarray(offset, offset + max);
    const last = offset + max >= data.length;
    const header = Buffer.alloc(5);
    header[0] = last ? 1 : 0;
    header.writeUInt16LE(slice.length, 1);
    header.writeUInt16LE(slice.length ^ 0xffff, 3);
    blocks.push(header, slice);
  }
  const body = Buffer.concat(blocks);
  const zlib = Buffer.alloc(2 + body.length + 4);
  zlib[0] = 0x78;
  zlib[1] = 0x01;
  body.copy(zlib, 2);
  zlib.writeUInt32BE(adler32(data), 2 + body.length);
  return zlib;
}

function adler32(data) {
  let a = 1;
  let b = 0;
  for (const byte of data) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}
