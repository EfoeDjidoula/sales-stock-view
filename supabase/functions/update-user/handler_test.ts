import { assertEquals, assertMatch } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { fakeAdmin, type FakeState, post } from "../_shared/fake-admin.ts";
import { makeHandler } from "./handler.ts";

// ADMIN_Y administers company Y. MULTI is attached to X and Y and currently works in Y; SOLO belongs to Y only.
const base = (): FakeState => ({
  callerId: "ADMIN_Y",
  profiles: { ADMIN_Y: "Y", MULTI: "Y", SOLO: "Y", ROOT: null },
  memberships: { MULTI: 1 },
  emails: { MULTI: "multi@groupe.test", SOLO: "solo@y.test" },
});

const run = async (state: FakeState, body: unknown) => {
  const admin = fakeAdmin(state);
  const res = await makeHandler(() => admin.client)(post(body));
  return { status: res.status, body: await res.json(), ...admin };
};

Deno.test("company admin cannot change the email of a multi-company account", async () => {
  const r = await run(base(), { user_id: "MULTI", email: "pirate@y.test" });
  assertEquals(r.status, 403);
  assertMatch(r.body.error, /super administrateur/);
  assertEquals(r.authUpdates, []);
  assertEquals(r.profileUpdates, []);
});

Deno.test("a refused email change does not apply the name sent with it", async () => {
  const r = await run(base(), { user_id: "MULTI", email: "pirate@y.test", full_name: "Nouveau Nom" });
  assertEquals(r.status, 403);
  assertEquals(r.authUpdates, []);
  assertEquals(r.profileUpdates, []);
});

Deno.test("company admin can still rename a multi-company account", async () => {
  const r = await run(base(), { user_id: "MULTI", full_name: "Adelaide A." });
  assertEquals(r.status, 200);
  assertEquals(r.authUpdates, [{ userId: "MULTI", attrs: { user_metadata: { full_name: "Adelaide A." } } }]);
  assertEquals(r.profileUpdates, [{ userId: "MULTI", values: { full_name: "Adelaide A." } }]);
});

Deno.test("resending the unchanged email of a multi-company account is accepted", async () => {
  const r = await run(base(), { user_id: "MULTI", email: "Multi@Groupe.test", full_name: "Adelaide A." });
  assertEquals(r.status, 200);
  assertEquals(r.authUpdates[0].attrs.email, "multi@groupe.test");
});

Deno.test("company admin can still change the email of a single-company account", async () => {
  const r = await run(base(), { user_id: "SOLO", email: "new@y.test" });
  assertEquals(r.status, 200);
  assertEquals(r.authUpdates, [{ userId: "SOLO", attrs: { email: "new@y.test", email_confirm: true } }]);
});

Deno.test("platform admin can change the email of a multi-company account", async () => {
  const r = await run({ ...base(), callerId: "ROOT", platformAdmins: ["ROOT"] }, { user_id: "MULTI", email: "new@groupe.test" });
  assertEquals(r.status, 200);
  assertEquals(r.authUpdates, [{ userId: "MULTI", attrs: { email: "new@groupe.test", email_confirm: true } }]);
});

Deno.test("email change is refused when the attachment check fails", async () => {
  const r = await run({ ...base(), membershipError: true }, { user_id: "SOLO", email: "new@y.test" });
  assertEquals(r.status, 500);
  assertEquals(r.authUpdates, []);
});
