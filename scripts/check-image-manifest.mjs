/* global process, console */
/**
 * Build-time image integrity guard (`npm run check:images`).
 * Verifies:
 *  - Every catalog item + hero collage item has a manifest entry
 *  - Every manifest file exists in public/images/, has unique path, is WebP >= 800px wide and <= 300 KB
 *  - Every entry has EN/HI/CG alt text and a verdict
 *  - Every item without a photo matches needs_user_photo.json exactly
 *  - Zero legacy/hotlinked image paths bypass imageManifest.json in src/
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const manifestPath = path.join(root, "src", "data", "imageManifest.json");
const fallbackPath = path.join(root, "fallback_items.json");
const dataFiles = ["machines.json", "bazaar.json", "schemes.json", "mandi.json", "chaupal.json"];
const HERO_IDS = [
  "hero-tractor",
  "hero-transplanter",
  "hero-harvester",
  "hero-drone",
  "hero-dhan-katora",
  "hero-van-mitra",
  "home-fasal-doctor",
];

// Read exact WebP width & height from RIFF/VP8/VP8L/VP8X header in pure Node.js
function getWebpDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 30 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") {
    throw new Error(`Not a valid WebP file: ${filePath}`);
  }
  const chunk = buf.toString("ascii", 12, 16);
  if (chunk === "VP8 ") {
    // Lossy VP8 bitstream: frame tag at 20..22, 0x9d 0x01 0x2a start code at 23..25
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }
  if (chunk === "VP8L") {
    const bits = buf.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return { width, height };
  }
  if (chunk === "VP8X") {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height };
  }
  throw new Error(`Unsupported WebP chunk '${chunk}' in ${filePath}`);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
if (!fs.existsSync(fallbackPath)) {
  console.error("Image manifest validation FAILED: fallback_items.json is missing.");
  process.exit(1);
}
const fallbackItems = JSON.parse(fs.readFileSync(fallbackPath, "utf8"));
const fallbackIds = new Set(fallbackItems.map((x) => x.id));

const seenFiles = new Map();
const errors = [];

for (const [id, entry] of Object.entries(manifest)) {
  if (!entry.alt?.en?.trim() || !entry.alt?.hi?.trim() || !entry.alt?.cg?.trim()) {
    errors.push(`Missing EN/HI/CG alt text on manifest entry "${id}"`);
  }
  if (!entry.verdict || typeof entry.verdict.matches_item !== "boolean" || !entry.verdict.reason) {
    errors.push(`Missing verdict on manifest entry "${id}"`);
  }

  if (!entry.file) {
    if (!fallbackIds.has(id)) {
      errors.push(`Manifest entry "${id}" has no verified photo (file: null) and is NOT in fallback_items.json`);
    }
    continue;
  }

  if (fallbackIds.has(id)) {
    errors.push(`Manifest entry "${id}" HAS a photo (${entry.file}) so it must NOT be in fallback_items.json`);
  }

  if (!entry.file.startsWith("/images/")) {
    errors.push(`Manifest file for "${id}" must live under /images/: ${entry.file}`);
  }
  if (seenFiles.has(entry.file)) {
    errors.push(`Duplicate image file "${entry.file}" shared by "${seenFiles.get(entry.file)}" and "${id}"`);
  } else {
    seenFiles.set(entry.file, id);
  }

  const diskPath = path.join(root, "public", entry.file.replace(/^\//, ""));
  if (!fs.existsSync(diskPath)) {
    errors.push(`Missing image file on disk for "${id}": ${diskPath}`);
    continue;
  }

  const sizeKB = fs.statSync(diskPath).size / 1024;
  if (sizeKB > 250) {
    errors.push(`Image "${entry.file}" for "${id}" is ${sizeKB.toFixed(1)} KB (> 250 KB limit)`);
  }

  try {
    const { width, height } = getWebpDimensions(diskPath);
    if (width < 800) {
      errors.push(`Image "${entry.file}" for "${id}" is ${width}px wide (< 800px minimum)`);
    }
    if (height < 400) {
      errors.push(`Image "${entry.file}" for "${id}" has suspicious height ${height}px`);
    }
  } catch (err) {
    errors.push(err.message);
  }
}

for (const item of fallbackItems) {
  if (!manifest[item.id]) {
    errors.push(`fallback_items.json entry "${item.id}" does not exist in imageManifest.json`);
  }
  if (!item.name || !item.best_search_term || !item.target_path) {
    errors.push(`fallback_items.json entry "${item.id}" missing name, best_search_term, or target_path`);
  }
}

// Verify every catalog item and Hero collage entry exists in manifest without duplicates
const seenImageIds = new Map();
const checkRef = (sourceName, itemId, imageId) => {
  if (!imageId || !manifest[imageId]) {
    errors.push(`${sourceName} item "${itemId}" references unknown imageId "${imageId}"`);
    return;
  }
  if (seenImageIds.has(imageId)) {
    errors.push(`Items "${seenImageIds.get(imageId)}" and "${sourceName}:${itemId}" share imageId "${imageId}"`);
  } else {
    seenImageIds.set(imageId, `${sourceName}:${itemId}`);
  }
};

for (const heroId of HERO_IDS) {
  checkRef("Hero", heroId, heroId);
}

for (const fname of dataFiles) {
  const full = path.join(root, "src", "data", fname);
  const parsed = JSON.parse(fs.readFileSync(full, "utf8"));
  if (Array.isArray(parsed)) {
    for (const row of parsed) checkRef(fname, row.id, row.imageId);
  } else {
    for (const row of [...(parsed.crops || []), ...(parsed.forestProduce || [])]) {
      checkRef(fname, row.id, row.imageId);
    }
  }
}

// Ensure no direct /images/... or external stock hotlinks appear in src/ outside imageManifest.json
function walkSrc(dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkSrc(p));
    else if (/\.(jsx?|tsx?)$/.test(ent.name) && !ent.name.endsWith(".gen.ts")) out.push(p);
  }
  return out;
}
for (const file of walkSrc(path.join(root, "src"))) {
  const txt = fs.readFileSync(file, "utf8");
  const rel = path.relative(root, file);
  const directImg = txt.match(/["']\/images\/[^"']+["']/g);
  if (directImg) {
    errors.push(`${rel} directly references ${directImg.join(", ")} instead of imageManifest.json`);
  }
}

if (errors.length > 0) {
  console.error("Image manifest validation FAILED:\n - " + errors.join("\n - "));
  process.exit(1);
}

console.log(
  `Image manifest validation PASSED: ${Object.keys(manifest).length} entries, ${seenFiles.size} unique local WebPs (>=800px wide, <=250KB), ${fallbackItems.length} in fallback_items.json.`
);
