/* global process, console */
/**
 * Audit every t("...") and known dynamic translation key across src/ against EN, HI, and CG
 * dictionaries in src/lib/i18n.jsx, and fail on missing JSX Link imports.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const i18nPath = path.join(root, "src", "lib", "i18n.jsx");
const i18nSrc = fs.readFileSync(i18nPath, "utf8");

// Parse EN, HI, and CG dictionaries cleanly by splitting sections `  en: {`, `  hi: {`, `  cg: {`
function extractSection(langCode, nextLangCode) {
  const startMarker = `\n  ${langCode}: {`;
  const start = i18nSrc.indexOf(startMarker);
  if (start < 0) throw new Error(`Missing language block '${langCode}' in i18n.jsx`);
  const end = nextLangCode ? i18nSrc.indexOf(`\n  ${nextLangCode}: {`, start) : i18nSrc.indexOf("\n};", start);
  const block = i18nSrc.slice(start, end);
  const map = {};
  const re = /^\s*"([^"]+)":\s*"((?:[^"\\]|\\.)*)"/gm;
  let m;
  while ((m = re.exec(block)) !== null) {
    map[m[1]] = m[2];
  }
  return map;
}

const dicts = {
  en: extractSection("en", "hi"),
  hi: extractSection("hi", "cg"),
  cg: extractSection("cg", null),
};

// Walk all .js / .jsx files in src/
function walk(dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(p));
    else if (/\.(jsx?|tsx?)$/.test(ent.name) && !ent.name.endsWith("routeTree.gen.ts")) out.push(p);
  }
  return out;
}

const files = walk(path.join(root, "src"));
const referencedKeys = new Set();
const errors = [];

// Add dynamic key families used cleanly via template literals or object tables
const DYNAMIC_KNOWN_KEYS = [
  "mandi.plains", "mandi.bastar", "mandi.hills",
  "chaupal.canal", "chaupal.power", "chaupal.seed", "chaupal.road",
  "chaupal.comm", "chaupal.prog", "chaupal.resolved", "chaupal.all",
  "owner.avail", "owner.booked", "owner.inUse", "owner.maint", "owner.pending",
];
for (const k of DYNAMIC_KNOWN_KEYS) referencedKeys.add(k);

for (const file of files) {
  const src = fs.readFileSync(file, "utf8");
  const rel = path.relative(root, file);

  // Check static t("...") calls and { key: "i18n.key" } / labelKey: "..."
  const callRe = /\bt\(\s*"([a-zA-Z0-9_.-]+)"/g;
  let m;
  while ((m = callRe.exec(src)) !== null) referencedKeys.add(m[1]);

  const objRe = /\b(?:key|labelKey)\s*:\s*"([a-zA-Z0-9_.-]+\.[a-zA-Z0-9_.-]+)"/g;
  while ((m = objRe.exec(src)) !== null) referencedKeys.add(m[1]);

  const catRe = /\bstatus\b|\bSTATUS\b/;
  if (catRe.test(src)) {
    const bareRe = /"((?:nav|home|rent|book|inst|profile|owner|doctor|yojana|mandi|bazaar|mausam|chaupal|chat|notif|voice|ai)\.[a-zA-Z0-9_.-]+)"/g;
    while ((m = bareRe.exec(src)) !== null) referencedKeys.add(m[1]);
  }

  // Verify every JSX component tag (<PascalCase>) is imported or declared in the file
  const stripped = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "").replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""');
  const tagRe = /<([A-Z][A-Za-z0-9_]*)(?:[\s/>])/g;
  while ((m = tagRe.exec(stripped)) !== null) {
    const tag = m[1];
    const declRe = new RegExp(`(?:\\bimport\\b[\\s\\S]*?\\b${tag}\\b|\\b(?:function|class|const|let|var)\\s+${tag}\\b|\\{[^}]*\\b${tag}\\b[^}]*\\}\\s*=)`);
    if (!declRe.test(src)) {
      errors.push(`${rel}: uses <${tag}> without importing or declaring ${tag}`);
    }
  }
}

for (const key of Array.from(referencedKeys).sort()) {
  for (const lang of ["en", "hi", "cg"]) {
    const val = dicts[lang][key];
    if (!val || val === key || /^[a-z]+\.[a-z]+(\.[a-z]+)?$/.test(val)) {
      errors.push(`Missing or raw key in '${lang}': "${key}"`);
    }
  }
}

if (errors.length > 0) {
  console.error("i18n & JSX audit FAILED:\n - " + errors.join("\n - "));
  process.exit(1);
}

console.log(
  `i18n & JSX audit PASSED: ${referencedKeys.size} keys verified across EN/HI/CG; all JSX component imports verified across ${files.length} files.`
);
