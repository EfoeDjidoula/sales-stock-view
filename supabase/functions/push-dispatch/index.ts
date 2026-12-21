// Sends queued mobile alerts through Expo Push. Woken by the database after each event (shared secret, no user session).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { buildMessage, isUnregistered, type ExpoMessage, type Lang, type OutboxKind, type OutboxPayload } from "./messages.ts";

const EXPO_SEND = "https://exp.host/--/api/v2/push/send";
const EXPO_RECEIPTS = "https://exp.host/--/api/v2/push/getReceipts";
const json = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function expo(url: string, body: unknown) {
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
  const token = Deno.env.get("EXPO_ACCESS_TOKEN");
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const parsed = await res.json().catch(() => null);
  if (!res.ok || !parsed || parsed.data === undefined) throw new Error(`Expo ${res.status}`);
  return parsed.data;
}

async function dropTokens(db: SupabaseClient, tokens: string[]) {
  if (tokens.length) await db.from("push_devices").delete().in("token", tokens);
}

/** Receipts of earlier sends: Expo reports uninstalled apps there, after delivery to Apple/Google. */
async function checkReceipts(db: SupabaseClient): Promise<number> {
  const before = new Date(Date.now() - 60_000).toISOString();
  const { data: tickets } = await db.from("push_tickets").select("ticket_id, token").lt("created_at", before).order("created_at").limit(300);
  if (!tickets?.length) return 0;
  const receipts = await expo(EXPO_RECEIPTS, { ids: tickets.map((t) => t.ticket_id) }) as Record<string, { status?: string; details?: { error?: string } }>;
  const done = tickets.filter((t) => receipts[t.ticket_id]);
  await dropTokens(db, done.filter((t) => isUnregistered(receipts[t.ticket_id])).map((t) => t.token));
  if (done.length) await db.from("push_tickets").delete().in("ticket_id", done.map((t) => t.ticket_id));
  await db.from("push_tickets").delete().lt("created_at", new Date(Date.now() - 86_400_000).toISOString());
  return done.length;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Méthode non autorisée" });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfg } = await db.from("push_dispatch_config").select("secret").maybeSingle();
  const given = req.headers.get("x-push-secret") ?? "";
  if (!cfg?.secret || !sameSecret(given, cfg.secret)) return json(401, { error: "Non autorisé" });

  const { data: events, error } = await db.rpc("push_claim", { _limit: 50 });
  if (error) return json(500, { error: "Lecture des alertes impossible" });

  let sent = 0, skipped = 0, failed = 0;
  for (const ev of events ?? []) {
    try {
      const { data: devices, error: devError } = await db.from("push_devices").select("token, lang").in("user_id", ev.recipients);
      if (devError) throw new Error("Lecture des téléphones impossible");
      if (!devices?.length) {
        await db.from("push_outbox").update({ status: "skipped", sent_at: new Date().toISOString() }).eq("id", ev.id);
        skipped++;
        continue;
      }
      const messages: ExpoMessage[] = devices.map((d) =>
        buildMessage(ev.kind as OutboxKind, ev.payload as OutboxPayload, (d.lang === "en" ? "en" : "fr") as Lang, d.token));
      const dead: string[] = [];
      const tickets: { ticket_id: string; token: string }[] = [];
      for (let i = 0; i < messages.length; i += 100) {
        const chunk = messages.slice(i, i + 100);
        const result = await expo(EXPO_SEND, chunk) as { status?: string; id?: string; details?: { error?: string } }[];
        result.forEach((t, k) => {
          if (isUnregistered(t)) dead.push(chunk[k].to);
          else if (t?.status === "ok" && t.id) tickets.push({ ticket_id: t.id, token: chunk[k].to });
        });
      }
      await dropTokens(db, dead);
      if (tickets.length) await db.from("push_tickets").upsert(tickets, { onConflict: "ticket_id" });
      await db.from("push_outbox").update({ status: "sent", sent_at: new Date().toISOString(), last_error: null }).eq("id", ev.id);
      sent++;
    } catch (e) {
      // Back to the queue: retried at the next event, at most 5 attempts within 24 h.
      const last = ev.attempts >= 5;
      await db.from("push_outbox").update({ status: last ? "failed" : "pending", last_error: (e as Error).message.slice(0, 200) }).eq("id", ev.id);
      failed++;
    }
  }

  let receipts = 0;
  try { receipts = await checkReceipts(db); } catch (e) { console.error("receipts", (e as Error).message); }
  return json(200, { sent, skipped, failed, receipts });
});
