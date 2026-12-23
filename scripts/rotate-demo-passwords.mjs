// Rotates the passwords of the seeded demo accounts to DEMO_PASSWORD (reviewer accounts) and
// DEMO_PRIVATE_PASSWORD (all others) from .env.local. Only fixed demo ids whose email matches
// are touched; anything unexpected aborts the whole change. Requires --confirm.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { assertLinkedProject } from "./supabase-guard.mjs";

const REVIEWER = [
  ["d0000000-0000-4000-8000-000000000009", "manager@urbankitchen.example.com"],
  ["d0000000-0000-4000-8000-000000000010", "cashier@urbankitchen.example.com"],
  ["d0000000-0000-4000-8000-000000000011", "waiter@urbankitchen.example.com"],
  ["d0000000-0000-4000-8000-000000000012", "kitchen@urbankitchen.example.com"],
];
const PRIVATE = [
  ["d0000000-0000-4000-8000-000000000001", "owner@spiceroute.example.com"],
  ["d0000000-0000-4000-8000-000000000002", "manager@spiceroute.example.com"],
  ["d0000000-0000-4000-8000-000000000003", "cashier@spiceroute.example.com"],
  ["d0000000-0000-4000-8000-000000000004", "waiter@spiceroute.example.com"],
  ["d0000000-0000-4000-8000-000000000005", "kitchen@spiceroute.example.com"],
  ["d0000000-0000-4000-8000-000000000006", "owner@coastalcurry.example.com"],
  ["d0000000-0000-4000-8000-000000000007", "qa.onboarding@dineflow.example.com"],
  ["d0000000-0000-4000-8000-000000000008", "owner@urbankitchen.example.com"],
  ["e0000000-0000-4000-8000-000000000001", "qa.cashier@dineflow.example.com"],
  ["e0000000-0000-4000-8000-000000000002", "qa.kitchen@dineflow.example.com"],
];

if (!process.argv.includes("--confirm")) {
  console.error("Refusing to change passwords without --confirm.");
  process.exit(1);
}
const ref = assertLinkedProject();
const reviewer = process.env.DEMO_PASSWORD;
const privatePassword = process.env.DEMO_PRIVATE_PASSWORD;
const valid = (v) => typeof v === "string" && v.length >= 16 && /^[A-Za-z0-9@#%+=_-]+$/.test(v);
if (!valid(reviewer) || !valid(privatePassword) || reviewer === privatePassword) {
  console.error("DEMO_PASSWORD and DEMO_PRIVATE_PASSWORD must be different, 16+ safe characters.");
  process.exit(1);
}

const rows = [
  ...REVIEWER.map(([id, email]) => `('${id}'::uuid, '${email}', '${reviewer}')`),
  ...PRIVATE.map(([id, email]) => `('${id}'::uuid, '${email}', '${privatePassword}')`),
].join(",\n  ");
const sql = `begin;
create temp table rotate_users (id uuid primary key, email text not null, password text not null) on commit drop;
insert into rotate_users values
  ${rows};
do $$
begin
  if (select count(*) from rotate_users r join auth.users u on u.id = r.id and lower(u.email) = r.email)
     <> (select count(*) from rotate_users) then
    raise exception 'Rotation refused: a demo id is missing or belongs to a different email';
  end if;
end $$;
update auth.users u
set encrypted_password = extensions.crypt(r.password, extensions.gen_salt('bf')), updated_at = now()
from rotate_users r
where u.id = r.id and lower(u.email) = r.email;
commit;
select count(*) as rotated from auth.users where updated_at > now() - interval '1 minute'
  and id in (${[...REVIEWER, ...PRIVATE].map(([id]) => `'${id}'`).join(", ")});
`;

const dir = mkdtempSync(join(tmpdir(), "dineflow-rotate-"));
try {
  const file = join(dir, "rotate.sql");
  writeFileSync(file, sql, { mode: 0o600 });
  const output = execFileSync(
    "npx",
    ["supabase", "db", "query", `--remote=${ref}`, "--yes", "-o", "table", "-f", file],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  console.log(output.replace(/encrypted_password.*$/gm, ""));
} catch (error) {
  console.error("Rotation failed:", (error.stderr?.toString() || error.message).slice(0, 500));
  process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
