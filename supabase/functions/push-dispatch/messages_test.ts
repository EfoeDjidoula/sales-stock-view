import { assertEquals } from "jsr:@std/assert@1";
import { buildMessage, displayDay, isUnregistered } from "./messages.ts";

const T = "ExponentPushToken[abc]";

Deno.test("validated sale: texts and data contract", () => {
  const fr = buildMessage("validated", { entry_id: "E1", date: "2026-12-16", at: 1700 }, "fr", T);
  assertEquals(fr.title, "Vente validée");
  assertEquals(fr.body, "La journée du 16/12/2026 a été validée par le contrôleur N+1.");
  assertEquals(fr.channelId, "decision");
  assertEquals(fr.data.lov, { kind: "decision", id: "entry:E1:valide" });
  assertEquals(typeof fr.data.alert, "string");
  assertEquals(fr.data.alert, '{"id":"entry:E1:valide","kind":"validated","at":1700,"date":"2026-12-16"}');
  const en = buildMessage("validated", { entry_id: "E1", date: "2026-12-16", at: 1700 }, "en", T);
  assertEquals(en.title, "Sale validated");
  assertEquals(en.body, "The day of 16/12/2026 was validated by the N+1 controller.");
});

Deno.test("rejected sale: reason shown only when present", () => {
  const fr = buildMessage("rejected", { entry_id: "E1", date: "2026-12-16", at: 99, reason: "index incohérent" }, "fr", T);
  assertEquals(fr.title, "Vente à corriger");
  assertEquals(fr.body, "La journée du 16/12/2026 a été rejetée : index incohérent. Touchez pour corriger.");
  assertEquals(fr.data.lov, { kind: "decision", id: "entry:E1:rejete:99" });
  assertEquals(fr.data.alert, '{"id":"entry:E1:rejete:99","kind":"rejected","at":99,"date":"2026-12-16","reason":"index incohérent"}');
  const en = buildMessage("rejected", { entry_id: "E1", date: "2026-12-16", at: 99, reason: "bad index" }, "en", T);
  assertEquals(en.title, "Sale to correct");
  assertEquals(en.body, "The day of 16/12/2026 was rejected: bad index. Tap to correct.");
  const none = buildMessage("rejected", { entry_id: "E1", date: "2026-12-16", at: 99, reason: null }, "fr", T);
  assertEquals(none.body, "La journée du 16/12/2026 a été rejetée. Touchez pour corriger.");
  assertEquals(JSON.parse(none.data.alert).reason, null);
  assertEquals(buildMessage("rejected", { entry_id: "E1", date: "2026-12-16", at: 99 }, "en", T).body,
    "The day of 16/12/2026 was rejected. Tap to correct.");
});

Deno.test("truck arrived: texts and data contract", () => {
  const p = { trip_id: "V1", at: 5, truck: "BJ 1234 RB", reference: "TR-0042" };
  const fr = buildMessage("truck", p, "fr", T);
  assertEquals(fr.title, "Camion arrivé");
  assertEquals(fr.body, "Le camion BJ 1234 RB (TR-0042) est sur place pour dépotage.");
  assertEquals(fr.channelId, "truck");
  assertEquals(fr.data.lov, { kind: "truck", id: "truck:V1" });
  assertEquals(fr.data.alert, '{"id":"truck:V1","kind":"truck","at":5,"arrivalId":"V1","truck":"BJ 1234 RB","reference":"TR-0042"}');
  const en = buildMessage("truck", p, "en", T);
  assertEquals(en.title, "Truck arrived");
  assertEquals(en.body, "Truck BJ 1234 RB (TR-0042) is on site for unloading.");
});

Deno.test("helpers", () => {
  assertEquals(displayDay("2026-01-05"), "05/01/2026");
  assertEquals(isUnregistered({ status: "error", details: { error: "DeviceNotRegistered" } }), true);
  assertEquals(isUnregistered({ status: "error", details: { error: "MessageRateExceeded" } }), false);
  assertEquals(isUnregistered({ status: "ok" }), false);
});
