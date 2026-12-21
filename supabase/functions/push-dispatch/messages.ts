// Pure builders for Expo push messages. The shapes below are a contract with the mobile app: do not rename fields.
export type Lang = "fr" | "en";
export type OutboxKind = "validated" | "rejected" | "truck";
export interface OutboxPayload {
  entry_id?: string; date?: string; at: number; reason?: string | null;
  trip_id?: string; truck?: string; reference?: string;
}
export interface ExpoMessage {
  to: string; title: string; body: string; channelId: "decision" | "truck";
  sound: "default"; priority: "high";
  data: { lov: { kind: "decision" | "truck"; id: string }; alert: string };
}

/** AAAA-MM-JJ → JJ/MM/AAAA (same reading in French and English). */
export function displayDay(iso: string | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso ?? "");
}

export function buildMessage(kind: OutboxKind, p: OutboxPayload, lang: Lang, to: string): ExpoMessage {
  const en = lang === "en";
  const base = { to, sound: "default" as const, priority: "high" as const };
  const day = displayDay(p.date);
  if (kind === "validated") {
    const id = `entry:${p.entry_id}:valide`;
    return {
      ...base, channelId: "decision",
      title: en ? "Sale validated" : "Vente validée",
      body: en ? `The day of ${day} was validated by the N+1 controller.` : `La journée du ${day} a été validée par le contrôleur N+1.`,
      data: { lov: { kind: "decision", id }, alert: JSON.stringify({ id, kind: "validated", at: p.at, date: p.date }) },
    };
  }
  if (kind === "rejected") {
    const id = `entry:${p.entry_id}:rejete:${p.at}`;
    const reason = p.reason?.trim() ? p.reason.trim() : null;
    const why = reason ? `: ${reason}` : "";
    return {
      ...base, channelId: "decision",
      title: en ? "Sale to correct" : "Vente à corriger",
      body: en
        ? `The day of ${day} was rejected${why}. Tap to correct.`
        : `La journée du ${day} a été rejetée${reason ? ` : ${reason}` : ""}. Touchez pour corriger.`,
      data: { lov: { kind: "decision", id }, alert: JSON.stringify({ id, kind: "rejected", at: p.at, date: p.date, reason }) },
    };
  }
  const id = `truck:${p.trip_id}`;
  return {
    ...base, channelId: "truck",
    title: en ? "Truck arrived" : "Camion arrivé",
    body: en
      ? `Truck ${p.truck} (${p.reference}) is on site for unloading.`
      : `Le camion ${p.truck} (${p.reference}) est sur place pour dépotage.`,
    data: { lov: { kind: "truck", id }, alert: JSON.stringify({ id, kind: "truck", at: p.at, arrivalId: p.trip_id, truck: p.truck, reference: p.reference }) },
  };
}

/** Tokens Expo reports as no longer registered, from push tickets or receipts. */
export function isUnregistered(entry: { status?: string; details?: { error?: string } } | null | undefined): boolean {
  return entry?.status === "error" && entry.details?.error === "DeviceNotRegistered";
}
