import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { zipSync } = require("../frontend/node_modules/fflate");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, "manifest.json"), "utf8"));
const version = manifest.version || "1.0.0";

const distIndex = path.join(rootDir, "dist", "index.html");
if (!fs.existsSync(distIndex)) {
  throw new Error("dist/index.html not found. Run frontend build first.");
}

const entries = {};
function addFile(relPosix, absPath) {
  const buf = fs.readFileSync(absPath);
  entries[relPosix] = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

function addDirRecursive(dirAbs, prefixPosix) {
  for (const item of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const full = path.join(dirAbs, item.name);
    const rel = prefixPosix ? `${prefixPosix}/${item.name}` : item.name;
    if (item.isDirectory()) {
      addDirRecursive(full, rel);
    } else if (item.isFile()) {
      addFile(rel, full);
    }
  }
}

addFile("manifest.json", path.join(rootDir, "manifest.json"));
addDirRecursive(path.join(rootDir, "i18n"), "i18n");
addDirRecursive(path.join(rootDir, "dist"), "dist");

const zipped = zipSync(entries, { level: 9 });
const outDir = path.join(rootDir, "release");
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `python-compiler-v${version}.oix`);
fs.writeFileSync(outFile, Buffer.from(zipped.buffer, zipped.byteOffset, zipped.byteLength));
console.log(`Packaged ${outFile} (${zipped.byteLength} bytes, ${Object.keys(entries).length} entries)`);
