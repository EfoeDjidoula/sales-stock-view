import { assertEquals, assertMatch } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { fakeAdmin, type FakeState, post } from "../_shared/fake-admin.ts";
import { makeHandler } from "./handler.ts";

// ADMIN_Y administers company Y. MULTI is attached to X and Y and currently works in Y; SOLO belongs to Y only.
const base = (): FakeState => ({
  callerId: "ADMIN_Y",
  profiles: { ADMIN_Y: "Y", MULTI: "Y", SOLO: "Y", ROOT: null },
  memberships: { MULTI: 1 },
});

const run = async (state: FakeState, body: unknown) => {
  const admin = fakeAdmin(state);
  const res = await makeHandler(() => admin.client)(post(body));
  return { status: res.status, body: await res.json(), ...admin };
};

for (const is_active of [false, true]) {
  Deno.test(`company admin cannot ${is_active ? "activate" : "deactivate"} a multi-company account`, async () => {
    const r = await run(base(), { user_id: "MULTI", is_active });
    assertEquals(r.status, 403);
    assertMatch(r.body.error, /super administrateur/);
    assertEquals(r.authUpdates, []);
    assertEquals(r.profileUpdates, []);
  });
}

Deno.test("company admin can still deactivate a single-company account", async () => {
  const r = await run(base(), { user_id: "SOLO", is_active: false });
  assertEquals(r.status, 200);
  assertEquals(r.authUpdates, [{ userId: "SOLO", attrs: { ban_duration: "876600h" } }]);
  assertEquals(r.profileUpdates, [{ userId: "SOLO", values: { is_active: false } }]);
});

Deno.test("platform admin can deactivate and reactivate a multi-company account", async () => {
  const state = { ...base(), callerId: "ROOT", platformAdmins: ["ROOT"] };
  const off = await run(state, { user_id: "MULTI", is_active: false });
  assertEquals(off.status, 200);
  assertEquals(off.authUpdates, [{ userId: "MULTI", attrs: { ban_duration: "876600h" } }]);
  const on = await run(state, { user_id: "MULTI", is_active: true });
  assertEquals(on.status, 200);
  assertEquals(on.authUpdates, [{ userId: "MULTI", attrs: { ban_duration: "none" } }]);
});

Deno.test("status change is refused when the attachment check fails", async () => {
  const r = await run({ ...base(), membershipError: true }, { user_id: "SOLO", is_active: false });
  assertEquals(r.status, 403);
  assertEquals(r.authUpdates, []);
});
