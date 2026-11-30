// Reproducible favicon conversion from the approved Figma AD Me logo asset.
import sharp from "sharp";
import { writeFileSync } from "node:fs";
const source = "public/brand/figma/logo.png";
const { width, height } = await sharp(source).metadata();
const crop = await sharp(source)
  .extract({
    left: Math.floor(width * 0.148),
    top: Math.floor(height * 0.23),
    width: Math.floor(width * 0.205),
    height: Math.floor(height * 0.56),
  })
  .png()
  .toBuffer();
const symbol = await sharp(crop).trim().png().toBuffer();
await sharp(symbol)
  .resize(512, 512, { fit: "contain", background: "#faf9fd" })
  .png()
  .toFile("public/brand/ad-me-symbol-purple.png");
await sharp(symbol)
  .resize(180, 180, { fit: "contain", background: "#faf9fd" })
  .png()
  .toFile("public/apple-touch-icon.png");
const sizes = [16, 32, 48];
const entries = await Promise.all(
  sizes.map((size) =>
    sharp(symbol)
      .resize(size, size, { fit: "contain", background: "#faf9fd" })
      .png()
      .toBuffer(),
  ),
);
const header = Buffer.alloc(6 + 16 * entries.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(entries.length, 4);
let offset = header.length;
entries.forEach((entry, i) => {
  const base = 6 + 16 * i;
  header[base] = sizes[i];
  header[base + 1] = sizes[i];
  header.writeUInt16LE(1, base + 4);
  header.writeUInt16LE(32, base + 6);
  header.writeUInt32LE(entry.length, base + 8);
  header.writeUInt32LE(offset, base + 12);
  offset += entry.length;
});
writeFileSync("public/favicon.ico", Buffer.concat([header, ...entries]));
console.log("Generated purple logo icons at 16/32/48, 180 and 512 pixels");
