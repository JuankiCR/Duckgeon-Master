import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_V2 = path.resolve(__dirname, "..");
const SOURCE_DIR = path.resolve(ROOT_V2, "..", "jkDnD", "src", "data", "seed");
const TARGET_DIR = path.resolve(ROOT_V2, "src", "data", "srd");

function snakeToCamel(key) {
  return key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

function normalizeObject(input) {
  if (Array.isArray(input)) {
    return input.map(normalizeObject);
  }
  if (input && typeof input === "object") {
    const result = {};
    for (const [k, v] of Object.entries(input)) {
      result[snakeToCamel(k)] = normalizeObject(v);
    }
    return result;
  }
  return input;
}

const FILE_MAP = [
  ["currencies.json", "currencies.json"],
  ["conditions.json", "conditions.json"],
  ["equipment.json", "equipment.json"],
  ["races.json", "races.json"],
  ["classes.json", "classes.json"],
  ["all_spells.json", "spells.json"],
  ["all_monsters.json", "monsters.json"],
  ["magic_items.json", "magic-items.json"],
];

function main() {
  if (!fs.existsSync(SOURCE_DIR)) {
    throw new Error(`No se encontró la carpeta de seeds v1: ${SOURCE_DIR}`);
  }
  fs.mkdirSync(TARGET_DIR, { recursive: true });

  console.log("Migrando seeds SRD 5.1 ES desde jkDnD/ (solo lectura) -> duckgeon-master-v2/src/data/srd/\n");

  for (const [srcFile, dstFile] of FILE_MAP) {
    const srcPath = path.join(SOURCE_DIR, srcFile);
    const dstPath = path.join(TARGET_DIR, dstFile);
    const raw = JSON.parse(fs.readFileSync(srcPath, "utf8"));
    const normalized = normalizeObject(raw);
    fs.writeFileSync(dstPath, JSON.stringify(normalized, null, 2) + "\n", "utf8");
    console.log(`  OK  ${srcFile} -> ${dstFile} (${normalized.length} registros)`);
  }

  console.log("\nMigración completada.");
}

main();
