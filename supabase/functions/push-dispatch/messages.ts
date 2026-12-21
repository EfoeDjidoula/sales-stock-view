// Pure builders for Firebase Cloud Messaging data messages. The shapes below are a contract with the mobile app: do not rename fields.
export type Lang = "fr" | "en";
export type OutboxKind = "validated" | "rejected" | "truck";
export interface OutboxPayload {
  entry_id?: string; date?: string; at: number; reason?: string | null;
  trip_id?: string; truck?: string; reference?: string;
}
type Channel = "decision" | "truck";
/** Data-only message (no `notification` block): the app draws the alert itself, even when closed. All values are text. */
export interface FcmMessage {
  token: string;
  android: { priority: "HIGH" };
  data: { title: string; message: string; channelId: Channel; sound: "default"; body: string };
}

/** AAAA-MM-JJ → JJ/MM/AAAA (same reading in French and English). */
export function displayDay(iso: string | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso ?? "");
}

function fcm(token: string, channelId: Channel, id: string, title: string, message: string, alert: Record<string, unknown>): FcmMessage {
  return {
    token,
    android: { priority: "HIGH" },
    data: { title, message, channelId, sound: "default", body: JSON.stringify({ lov: { kind: channelId, id }, alert: JSON.stringify(alert) }) },
  };
}

export function buildMessage(kind: OutboxKind, p: OutboxPayload, lang: Lang, token: string): FcmMessage {
  const en = lang === "en";
  const day = displayDay(p.date);
  if (kind === "validated") {
    const id = `entry:${p.entry_id}:valide`;
    return fcm(token, "decision", id,
      en ? "Sale validated" : "Vente validée",
      en ? `The day of ${day} was validated by the N+1 controller.` : `La journée du ${day} a été validée par le contrôleur N+1.`,
      { id, kind: "validated", at: p.at, date: p.date });
  }
  if (kind === "rejected") {
    const id = `entry:${p.entry_id}:rejete:${p.at}`;
    const reason = p.reason?.trim() ? p.reason.trim() : null;
    return fcm(token, "decision", id,
      en ? "Sale to correct" : "Vente à corriger",
      en
        ? `The day of ${day} was rejected${reason ? `: ${reason}` : ""}. Tap to correct.`
        : `La journée du ${day} a été rejetée${reason ? ` : ${reason}` : ""}. Touchez pour corriger.`,
      { id, kind: "rejected", at: p.at, date: p.date, reason });
  }
  const id = `truck:${p.trip_id}`;
  return fcm(token, "truck", id,
    en ? "Truck arrived" : "Camion arrivé",
    en
      ? `Truck ${p.truck} (${p.reference}) is on site for unloading.`
      : `Le camion ${p.truck} (${p.reference}) est sur place pour dépotage.`,
    { id, kind: "truck", at: p.at, arrivalId: p.trip_id, truck: p.truck, reference: p.reference });
}

/** ok: delivered to Firebase; dead: phone no longer registered, forget it; retry: 429/5xx only; failed: never resent. */
export type SendOutcome = "ok" | "dead" | "retry" | "failed";

// deno-lint-ignore no-explicit-any
export function classifySend(status: number, body: any): SendOutcome {
  if (status >= 200 && status < 300) return "ok";
  if (status === 429 || status >= 500) return "retry";
  const err = body?.error ?? {};
  const details: Record<string, unknown>[] = Array.isArray(err.details) ? err.details : [];
  const code = (details.find((d) => typeof d?.errorCode === "string")?.errorCode as string | undefined) ?? err.status;
  if (status === 404 && code === "UNREGISTERED") return "dead";
  if (status === 400 && code === "INVALID_ARGUMENT") {
    const onToken = details.some((d) => Array.isArray(d?.fieldViolations)
      && (d.fieldViolations as { field?: string }[]).some((v) => /token/i.test(v?.field ?? "")))
      || /registration token/i.test(String(err.message ?? ""));
    return onToken ? "dead" : "failed";
  }
  return "failed";
}
