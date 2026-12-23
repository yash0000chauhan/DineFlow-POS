import { existsSync, readFileSync } from "node:fs";

/**
 * Returns the project ref every remote Supabase command must target, after
 * confirming the CLI link matches SUPABASE_PROJECT_REF. Exits on mismatch so a
 * script can never touch a different project in the same Supabase account.
 */
export function assertLinkedProject() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");

  const expected = process.env.SUPABASE_PROJECT_REF;
  if (!expected || !/^[a-z]{20}$/.test(expected)) {
    console.error("SUPABASE_PROJECT_REF is missing or malformed in .env.local");
    process.exit(1);
  }

  const linkFile = "supabase/.temp/project-ref";
  const linked = existsSync(linkFile) ? readFileSync(linkFile, "utf8").trim() : "";
  if (linked !== expected) {
    console.error(
      `Refusing to run: CLI is linked to "${linked || "nothing"}" but SUPABASE_PROJECT_REF is "${expected}".`,
    );
    process.exit(1);
  }

  return expected;
}
