import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { assertLinkedProject } from "./supabase-guard.mjs";

const SEED_FILES = ["supabase/seed/demo_seed.sql", "supabase/seed/urban_kitchen_seed.sql"];

const ref = assertLinkedProject();

const password = process.env.DEMO_PASSWORD;
if (!password || password.length < 12 || !/^[A-Za-z0-9@#%+=_-]+$/.test(password)) {
  console.error(
    "DEMO_PASSWORD must be set in .env.local (12+ chars, letters/digits/@#%+=_- only).",
  );
  process.exit(1);
}

const dir = mkdtempSync(join(tmpdir(), "dineflow-seed-"));
try {
  for (const seedFile of SEED_FILES) {
    const sql = readFileSync(seedFile, "utf8").replaceAll("__DEMO_PASSWORD__", password);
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
