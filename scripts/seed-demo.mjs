import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { assertLinkedProject } from "./supabase-guard.mjs";

const ref = assertLinkedProject();

const password = process.env.DEMO_PASSWORD;
if (!password || password.length < 12 || !/^[A-Za-z0-9@#%+=_-]+$/.test(password)) {
  console.error(
    "DEMO_PASSWORD must be set in .env.local (12+ chars, letters/digits/@#%+=_- only).",
  );
  process.exit(1);
}

const template = readFileSync("supabase/seed/demo_seed.sql", "utf8");
const sql = template.replaceAll("__DEMO_PASSWORD__", password);

const dir = mkdtempSync(join(tmpdir(), "dineflow-seed-"));
const file = join(dir, "seed.sql");
try {
  writeFileSync(file, sql, { mode: 0o600 });
  const output = execFileSync(
    "npx",
    ["supabase", "db", "query", `--remote=${ref}`, "--yes", "-o", "table", "-f", file],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  console.log(output);
} catch (error) {
  console.error("Seeding failed:", error.stderr?.toString() || error.message);
  process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
