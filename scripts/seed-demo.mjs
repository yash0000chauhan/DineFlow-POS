import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { assertLinkedProject } from "./supabase-guard.mjs";

const ALL_SEED_FILES = [
  "supabase/seed/demo_seed.sql",
  "supabase/seed/urban_kitchen_seed.sql",
  "supabase/seed/qa_staff_seed.sql",
];

// `npm run db:seed -- <file>` runs only the named seed files (must be listed above).
const requested = process.argv.slice(2);
const unknown = requested.filter((file) => !ALL_SEED_FILES.includes(file));
if (unknown.length > 0) {
  console.error(`Unknown seed file(s): ${unknown.join(", ")}`);
  process.exit(1);
}
const SEED_FILES = requested.length > 0 ? requested : ALL_SEED_FILES;

const ref = assertLinkedProject();

// DEMO_PASSWORD: reviewer accounts (Urban Kitchen manager, cashier, waiter, kitchen).
// DEMO_PRIVATE_PASSWORD: every other seeded account (owners, QA, other restaurants).
// Seeds only use them for accounts that don't exist yet; existing passwords are never changed.
const passwords = {
  __DEMO_PASSWORD__: process.env.DEMO_PASSWORD,
  __DEMO_PRIVATE_PASSWORD__: process.env.DEMO_PRIVATE_PASSWORD,
};
for (const [placeholder, value] of Object.entries(passwords)) {
  if (!value || value.length < 12 || !/^[A-Za-z0-9@#%+=_-]+$/.test(value)) {
    const name = placeholder.replaceAll("_", " ").trim().replaceAll(" ", "_");
    console.error(`${name} must be set in .env.local (12+ chars, letters/digits/@#%+=_- only).`);
    process.exit(1);
  }
}
if (passwords.__DEMO_PASSWORD__ === passwords.__DEMO_PRIVATE_PASSWORD__) {
  console.error("DEMO_PASSWORD and DEMO_PRIVATE_PASSWORD must differ.");
  process.exit(1);
}

const dir = mkdtempSync(join(tmpdir(), "dineflow-seed-"));
try {
  for (const seedFile of SEED_FILES) {
    let sql = readFileSync(seedFile, "utf8");
    for (const [placeholder, value] of Object.entries(passwords)) {
      sql = sql.replaceAll(placeholder, value);
    }
    const file = join(dir, "seed.sql");
    writeFileSync(file, sql, { mode: 0o600 });
    const output = execFileSync(
      "npx",
      ["supabase", "db", "query", `--remote=${ref}`, "--yes", "-o", "table", "-f", file],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
    console.log(`== ${seedFile}\n${output}`);
  }
} catch (error) {
  console.error("Seeding failed:", error.stderr?.toString() || error.message);
  process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
