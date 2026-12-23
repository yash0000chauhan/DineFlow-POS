import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

import { assertLinkedProject } from "./supabase-guard.mjs";

const ref = assertLinkedProject();
const [task, ...extraArgs] = process.argv.slice(2);

const tasks = {
  push: ["db", "push", `--remote=${ref}`],
  "push:dry": ["db", "push", `--remote=${ref}`, "--dry-run"],
  advisors: ["db", "advisors", `--remote=${ref}`, "--type", "all", "--level", "warn"],
  migrations: ["migration", "list", `--remote=${ref}`],
};

if (task === "types") {
  const result = spawnSync(
    "npx",
    ["supabase", "gen", "types", "--lang=typescript", `--remote=${ref}`, "--schema", "public"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
  writeFileSync("src/types/database.ts", result.stdout);
  console.log("Wrote src/types/database.ts");
} else if (task && task in tasks) {
  const result = spawnSync("npx", ["supabase", ...tasks[task], ...extraArgs], { stdio: "inherit" });
  process.exit(result.status ?? 1);
} else {
  console.error(
    `Usage: node scripts/supabase-remote.mjs <${["types", ...Object.keys(tasks)].join("|")}>`,
  );
  process.exit(1);
}
