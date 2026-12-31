import test from "node:test";
import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { readFileSync } from "node:fs";

const strip = nodeModule.stripTypeScriptTypes;
const file = new URL("../../../supabase/functions/invitations/index.ts", import.meta.url);

// Runs the real Edge Function against a fake client that mimics the signup trigger.
async function invite(role, caller = "ADMIN") {
  let handler;
  const row = { role: "INTERN", status: "PENDING" };
  globalThis.Deno = { env: { get: () => "https://x.test" }, serve: (h) => (handler = h) };
  globalThis.createClient = () => ({
    auth: { getUser: async () => ({ data: { user: { id: "caller" } } }), admin: { inviteUserByEmail: async () => ({ data: { user: { id: "new" } } }) } },
    from: () => {
      let patch;
      const q = {
        select: () => (patch ? (Object.assign(row, patch), Promise.resolve({ data: [{ ...row }] })) : q),
        eq: () => q,
        single: async () => ({ data: { role: caller, status: "ACTIVE" } }),
        upsert: async () => ({}),
        update: (values) => ((patch = values), q),
      };
      return q;
    },
  });
  const code = strip(readFileSync(file, "utf8").replace(/^import .*$/m, ""));
  await import(`data:text/javascript,${encodeURIComponent(code + `\n//${role}${caller}`)}`);
  const response = await handler(new Request("http://x", { method: "POST", headers: { Authorization: "Bearer t" }, body: JSON.stringify({ action: "invite", email: "a@b.test", full_name: "A", role }) }));
  return { status: response.status, row };
}

for (const role of ["ADMIN", "MENTOR", "INTERN"]) {
  test(`invited ${role} gets that role and is ACTIVE`, { skip: !strip }, async () => {
    const { status, row } = await invite(role);
    assert.equal(status, 200);
    assert.equal(row.role, role);
    assert.equal(row.status, "ACTIVE");
  });
}
test("unknown role is rejected", { skip: !strip }, async () => assert.equal((await invite("USER")).status, 400));
for (const caller of ["MENTOR", "INTERN"]) {
  test(`${caller} cannot invite`, { skip: !strip }, async () => assert.equal((await invite("ADMIN", caller)).status, 403));
}
