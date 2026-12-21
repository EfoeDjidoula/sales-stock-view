import { assertEquals } from "jsr:@std/assert@1";
import { buildMessage, classifySend, displayDay } from "./messages.ts";

const T = "fcm-token:APA91bExample";
const inner = (m: { data: { body: string } }) => JSON.parse(m.data.body) as { lov: unknown; alert: string };

Deno.test("validated sale: texts and data contract", () => {
  const fr = buildMessage("validated", { entry_id: "E1", date: "2026-12-16", at: 1700 }, "fr", T);
  assertEquals(fr.data.title, "Vente validée");
  assertEquals(fr.data.message, "La journée du 16/12/2026 a été validée par le contrôleur N+1.");
  assertEquals(fr.data.channelId, "decision");
  assertEquals(inner(fr).lov, { kind: "decision", id: "entry:E1:valide" });
  assertEquals(typeof inner(fr).alert, "string");
  assertEquals(inner(fr).alert, '{"id":"entry:E1:valide","kind":"validated","at":1700,"date":"2026-12-16"}');
  const en = buildMessage("validated", { entry_id: "E1", date: "2026-12-16", at: 1700 }, "en", T);
  assertEquals(en.data.title, "Sale validated");
  assertEquals(en.data.message, "The day of 16/12/2026 was validated by the N+1 controller.");
});

Deno.test("rejected sale: reason shown only when present", () => {
  const fr = buildMessage("rejected", { entry_id: "E1", date: "2026-12-16", at: 99, reason: "index incohérent" }, "fr", T);
  assertEquals(fr.data.title, "Vente à corriger");
  assertEquals(fr.data.message, "La journée du 16/12/2026 a été rejetée : index incohérent. Touchez pour corriger.");
  assertEquals(inner(fr).lov, { kind: "decision", id: "entry:E1:rejete:99" });
  assertEquals(inner(fr).alert, '{"id":"entry:E1:rejete:99","kind":"rejected","at":99,"date":"2026-12-16","reason":"index incohérent"}');
  const en = buildMessage("rejected", { entry_id: "E1", date: "2026-12-16", at: 99, reason: "bad index" }, "en", T);
  assertEquals(en.data.title, "Sale to correct");
  assertEquals(en.data.message, "The day of 16/12/2026 was rejected: bad index. Tap to correct.");
  const none = buildMessage("rejected", { entry_id: "E1", date: "2026-12-16", at: 99, reason: null }, "fr", T);
  assertEquals(none.data.message, "La journée du 16/12/2026 a été rejetée. Touchez pour corriger.");
  assertEquals(JSON.parse(inner(none).alert).reason, null);
  assertEquals(buildMessage("rejected", { entry_id: "E1", date: "2026-12-16", at: 99 }, "en", T).data.message,
    "The day of 16/12/2026 was rejected. Tap to correct.");
});

Deno.test("truck arrived: texts and data contract", () => {
  const p = { trip_id: "V1", at: 5, truck: "BJ 1234 RB", reference: "TR-0042" };
  const fr = buildMessage("truck", p, "fr", T);
  assertEquals(fr.data.title, "Camion arrivé");
  assertEquals(fr.data.message, "Le camion BJ 1234 RB (TR-0042) est sur place pour dépotage.");
  assertEquals(fr.data.channelId, "truck");
  assertEquals(inner(fr).lov, { kind: "truck", id: "truck:V1" });
  assertEquals(inner(fr).alert, '{"id":"truck:V1","kind":"truck","at":5,"arrivalId":"V1","truck":"BJ 1234 RB","reference":"TR-0042"}');
  const en = buildMessage("truck", p, "en", T);
  assertEquals(en.data.title, "Truck arrived");
  assertEquals(en.data.message, "Truck BJ 1234 RB (TR-0042) is on site for unloading.");
});

Deno.test("Firebase data-only message shape", () => {
  const m = buildMessage("truck", { trip_id: "V1", at: 5, truck: "BJ 1234 RB", reference: "TR-0042" }, "fr", T);
  assertEquals(Object.keys(m).sort(), ["android", "data", "token"]);
  assertEquals(m.token, T);
  assertEquals(m.android, { priority: "HIGH" });
  assertEquals(Object.keys(m.data).sort(), ["body", "channelId", "message", "sound", "title"]);
  assertEquals(m.data.sound, "default");
  assertEquals(Object.values(m.data).every((v) => typeof v === "string"), true);
  assertEquals(m.data.body,
    JSON.stringify({ lov: { kind: "truck", id: "truck:V1" }, alert: '{"id":"truck:V1","kind":"truck","at":5,"arrivalId":"V1","truck":"BJ 1234 RB","reference":"TR-0042"}' }));
});

Deno.test("send outcomes: stale phones dropped, retry only on 429 and 5xx", () => {
  const fcmErr = (status: string, errorCode: string, extra: unknown[] = []) => ({ error: { status, message: "x",
    details: [{ "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode }, ...extra] } });
  assertEquals(classifySend(200, { name: "projects/p/messages/1" }), "ok");
  assertEquals(classifySend(404, fcmErr("NOT_FOUND", "UNREGISTERED")), "dead");
  assertEquals(classifySend(404, { error: "route not found" }), "failed");
  assertEquals(classifySend(400, fcmErr("INVALID_ARGUMENT", "INVALID_ARGUMENT",
    [{ "@type": "type.googleapis.com/google.rpc.BadRequest", fieldViolations: [{ field: "message.token", description: "Invalid registration token" }] }])), "dead");
  assertEquals(classifySend(400, { error: { status: "INVALID_ARGUMENT", message: "The registration token is not a valid FCM registration token" } }), "dead");
  assertEquals(classifySend(400, { error: { status: "INVALID_ARGUMENT", message: "Android message is too big" } }), "failed");
  assertEquals(classifySend(401, null), "failed");
  assertEquals(classifySend(403, fcmErr("PERMISSION_DENIED", "SENDER_ID_MISMATCH")), "failed");
  assertEquals(classifySend(429, fcmErr("RESOURCE_EXHAUSTED", "QUOTA_EXCEEDED")), "retry");
  assertEquals(classifySend(500, null), "retry");
  assertEquals(classifySend(503, fcmErr("UNAVAILABLE", "UNAVAILABLE")), "retry");
});

Deno.test("helpers", () => {
  assertEquals(displayDay("2026-01-05"), "05/01/2026");
});
