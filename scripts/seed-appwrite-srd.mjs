import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client, TablesDB } from "node-appwrite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_V2 = path.resolve(__dirname, "..");
const ENV_PATH = path.join(ROOT_V2, ".env.local");
const SRD_DIR = path.join(ROOT_V2, "src", "data", "srd");

function loadEnvLocal() {
  if (!fs.existsSync(ENV_PATH)) return;
  const lines = fs.readFileSync(ENV_PATH, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function truncate(val, maxLen) {
  const s = String(val ?? "");
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function toRowId(prefix, rawSlug, fallbackIndex) {
  const clean = String(rawSlug || fallbackIndex)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const full = `${prefix}-${clean || fallbackIndex}`;
  return full.slice(0, 36).replace(/[-._]+$/, "") || `${prefix}-${fallbackIndex}`;
}

function readSeed(fileName) {
  const filePath = path.join(SRD_DIR, fileName);
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

const SEED_SPECS = [
  {
    key: "currencies",
    tableId: "srd_currencies",
    file: "currencies.json",
    mapRow: (item, idx) => ({
      rowId: toRowId("cur", item.code, idx),
      data: {
        name: truncate(item.name, 80),
        code: truncate(item.code, 8),
        copperValue: Math.round(Number(item.copperValue ?? 0)),
        goldValue: Number(item.goldValue ?? 0),
        weightLbsPerCoin: Number(item.weightLbsPerCoin ?? 0),
        description: String(item.description ?? ""),
      },
    }),
  },
  {
    key: "conditions",
    tableId: "srd_conditions",
    file: "conditions.json",
    mapRow: (item, idx) => ({
      rowId: toRowId("cond", item.slug, idx),
      data: {
        name: truncate(item.name, 80),
        slug: truncate(item.slug, 80),
        effects: String(item.effects ?? ""),
      },
    }),
  },
  {
    key: "equipment",
    tableId: "srd_equipment",
    file: "equipment.json",
    mapRow: (item, idx) => ({
      rowId: toRowId("eq", item.slug, idx),
      data: {
        name: truncate(item.name, 120),
        slug: truncate(item.slug, 120),
        category: truncate(item.category, 80),
        costCopper: Math.round(Number(item.costCopper ?? 0)),
        costDisplay: truncate(item.costDisplay ?? "0 pc", 40),
        weightLbs: Number(item.weightLbs ?? 0),
        payloadJson: JSON.stringify(item),
      },
    }),
  },
  {
    key: "races",
    tableId: "srd_races",
    file: "races.json",
    mapRow: (item, idx) => ({
      rowId: toRowId("race", item.slug, idx),
      data: {
        name: truncate(item.name, 80),
        slug: truncate(item.slug, 80),
        payloadJson: JSON.stringify(item),
      },
    }),
  },
  {
    key: "classes",
    tableId: "srd_classes",
    file: "classes.json",
    mapRow: (item, idx) => ({
      rowId: toRowId("cls", item.slug, idx),
      data: {
        name: truncate(item.name, 80),
        slug: truncate(item.slug, 80),
        hitDie: Math.round(Number(item.hitDie ?? 8)),
        payloadJson: JSON.stringify(item),
      },
    }),
  },
  {
    key: "spells",
    tableId: "srd_spells",
    file: "spells.json",
    mapRow: (item, idx) => ({
      rowId: toRowId("sp", item.slug, idx),
      data: {
        name: truncate(item.name, 120),
        slug: truncate(item.slug, 120),
        level: Math.round(Number(item.level ?? 0)),
        school: truncate(item.school ?? "Evocación", 60),
        payloadJson: JSON.stringify(item),
      },
    }),
  },
  {
    key: "monsters",
    tableId: "srd_monsters",
    file: "monsters.json",
    mapRow: (item, idx) => ({
      rowId: toRowId("mon", item.slug, idx),
      data: {
        name: truncate(item.name, 120),
        slug: truncate(item.slug, 120),
        type: truncate(item.type ?? "Bestia", 80),
        challengeRating: truncate(String(item.challengeRating ?? "0"), 16),
        payloadJson: JSON.stringify(item),
      },
    }),
  },
  {
    key: "magic_items",
    tableId: "srd_magic_items",
    file: "magic-items.json",
    mapRow: (item, idx) => ({
      rowId: toRowId("mi", item.slug, idx),
      data: {
        name: truncate(item.name, 140),
        slug: truncate(item.slug, 140),
        category: truncate(item.category ?? "Objeto maravilloso", 80),
        rarity: truncate(item.rarity ?? "Común", 60),
        payloadJson: JSON.stringify(item),
      },
    }),
  },
];

function parseArgs() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const onlyArg = args.find((a) => a.startsWith("--only="));
  const onlySet = onlyArg
    ? new Set(
        onlyArg
          .slice("--only=".length)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      )
    : null;
  return { dryRun, onlySet };
}

async function main() {
  const { dryRun, onlySet } = parseArgs();
  const specs = onlySet
    ? SEED_SPECS.filter((s) => onlySet.has(s.key) || onlySet.has(s.tableId))
    : SEED_SPECS;

  if (specs.length === 0) {
    throw new Error("Ninguna tabla SRD coincide con --only.");
  }

  let tablesDB = null;
  const databaseId =
    process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || "duckgeon_v2_db";

  if (!dryRun) {
    loadEnvLocal();
    const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;
    const projectId = process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;
    const apiKey = process.env.APPWRITE_API_KEY;
    if (!endpoint || !projectId || !apiKey) {
      throw new Error(
        "Faltan variables de entorno de Appwrite en .env.local (o usa --dry-run)."
      );
    }
    const client = new Client()
      .setEndpoint(endpoint)
      .setProject(projectId)
      .setKey(apiKey);
    tablesDB = new TablesDB(client);
  }

  console.log(
    `${dryRun ? "[DRY-RUN] " : ""}Sembrando SRD 5.1 ES en Appwrite 2.0 (${databaseId}, ${specs.length} tablas)...\n`
  );

  let totalRows = 0;
  for (const spec of specs) {
    const rawItems = readSeed(spec.file);
    const seenIds = new Set();
    let created = 0;
    let skipped = 0;

    for (let i = 0; i < rawItems.length; i++) {
      const mapped = spec.mapRow(rawItems[i], i);
      // Validar unicidad de rowId si dos slugs truncados colisionan
      let rowId = mapped.rowId;
      if (seenIds.has(rowId)) {
        const suffix = `-${i}`;
        rowId = `${rowId.slice(0, 36 - suffix.length)}${suffix}`;
      }
      seenIds.add(rowId);

      // Validar que ninguna columna obligatoria sea undefined/null
      for (const [k, v] of Object.entries(mapped.data)) {
        if (v === undefined || v === null || (typeof v === "number" && Number.isNaN(v))) {
          throw new Error(`Valor inválido en ${spec.tableId}.${k} (fila ${i}, id ${rowId})`);
        }
      }

      if (dryRun) {
        created += 1;
        continue;
      }

      try {
        await tablesDB.upsertRow({
          databaseId,
          tableId: spec.tableId,
          rowId,
          data: mapped.data,
        });
        created += 1;
      } catch (err) {
        if (err && typeof err === "object" && "code" in err && err.code === 409) {
          skipped += 1;
        } else {
          throw err;
        }
      }
    }

    totalRows += created;
    console.log(
      `  OK  ${spec.tableId.padEnd(18)} ${created} ${dryRun ? "validadas" : "sembradas"}${skipped ? ` (${skipped} omitidas)` : ""}`
    );
  }

  console.log(`\nSeeder SRD completado (${totalRows} filas ${dryRun ? "validadas" : "procesadas"}).`);
}

main().catch((err) => {
  console.error("Error en seeder SRD:", err);
  process.exit(1);
});
