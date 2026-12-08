/* eslint-disable no-console -- build script reports what it wrote */
// Turns the full-size generated PNGs in assets-src/ (git-ignored) into small WebP files in public/img/.
// Each image gets a large (≤1280 px wide) and a small (≤640 px) version, kept under BUDGET bytes where possible.
// The 3D vehicle sprites in assets-src/vehicles keep their transparency and are trimmed to one small size each.
// `node scripts/optimize-images.mjs vehicles` re-encodes only the vehicles.
import { mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const SRC = "assets-src";
const OUT = "public/img";
const GROUPS = ["modes", "places", "ui"];
const BUDGET = 150 * 1024;

async function encode(input, out, width) {
  for (let quality = 72; quality >= 42; quality -= 6) {
    await sharp(input).resize({ width, withoutEnlargement: true }).webp({ quality, effort: 6 }).toFile(out);
    const { size } = await stat(out);
    if (size <= BUDGET || quality <= 48) return { size, quality };
  }
  return { size: (await stat(out)).size, quality: 42 };
}

let total = 0;
const onlyVehicles = process.argv.includes("vehicles");
for (const group of onlyVehicles ? [] : GROUPS) {
  const dir = path.join(SRC, group);
  const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".png"));
  await mkdir(path.join(OUT, group), { recursive: true });
  for (const f of files) {
    const name = path.basename(f, ".png");
    for (const [suffix, width] of [
      ["", 1280],
      ["-640", 640],
    ]) {
      const out = path.join(OUT, group, `${name}${suffix}.webp`);
      const { size, quality } = await encode(path.join(dir, f), out, width);
      total += size;
      console.log(`${out.padEnd(34)} ${(size / 1024).toFixed(0).padStart(4)} KB  q${quality}`);
    }
  }
}
const vehicles = (await readdir(path.join(SRC, "vehicles")).catch(() => [])).filter((f) =>
  f.endsWith(".png"),
);
await mkdir(path.join(OUT, "vehicles"), { recursive: true });
for (const f of vehicles) {
  const out = path.join(OUT, "vehicles", `${path.basename(f, ".png")}.webp`);
  await sharp(path.join(SRC, "vehicles", f))
    .trim()
    .resize({ width: 360, height: 360, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80, alphaQuality: 90, effort: 6 })
    .toFile(out);
  const { size } = await stat(out);
  total += size;
  console.log(`${out.padEnd(34)} ${(size / 1024).toFixed(0).padStart(4)} KB`);
}
console.log(`total ${(total / 1024 / 1024).toFixed(2)} MB`);

// Top-down sprites laid flat on the map (nose pointing up): the moving and parked vehicles on Route.
const tops = (await readdir(path.join(SRC, "vehicles-top")).catch(() => [])).filter((f) =>
  f.endsWith(".png"),
);
await mkdir(path.join(OUT, "vehicles", "top"), { recursive: true });
for (const f of tops) {
  const out = path.join(OUT, "vehicles", "top", `${path.basename(f, ".png")}.webp`);
  await sharp(path.join(SRC, "vehicles-top", f))
    .trim()
    .resize({ width: 200, height: 200, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80, alphaQuality: 90, effort: 6 })
    .toFile(out);
  console.log(out, (await stat(out)).size);
}
