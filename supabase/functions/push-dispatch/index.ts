// Sends queued mobile alerts through Firebase Cloud Messaging. Woken by the database after each event (shared secret, no user session).
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { buildMessage, classifySend, type FcmMessage, type Lang, type OutboxKind, type OutboxPayload, type SendOutcome } from "./messages.ts";

const FCM_SEND = "https://connector-gateway.lovable.dev/firebase_messaging/v1/projects/_/messages:send";
const json = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function send(message: FcmMessage, headers: Record<string, string>): Promise<{ outcome: SendOutcome; error?: string }> {
  try {
    const res = await fetch(FCM_SEND, { method: "POST", headers, body: JSON.stringify({ message }), signal: AbortSignal.timeout(15000) });
    const text = await res.text();
    let body: unknown = null;
    try { body = JSON.parse(text); } catch { /* non-JSON error page */ }
    const outcome = classifySend(res.status, body);
    if (outcome === "ok") return { outcome };
    // Never log the phone token: status and provider error only.
    const error = `FCM ${res.status}: ${text.replaceAll(message.token, "<token>").slice(0, 300)}`;
    console.error(error);
    return { outcome, error };
  } catch (e) {
    return { outcome: "retry", error: `FCM unreachable: ${(e as Error).message}` };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Méthode non autorisée" });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfg } = await db.from("push_dispatch_config").select("secret").maybeSingle();
  const given = req.headers.get("x-push-secret") ?? "";
  if (!cfg?.secret || !sameSecret(given, cfg.secret)) return json(401, { error: "Non autorisé" });

  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  const connectionKey = Deno.env.get("FIREBASE_MESSAGING_API_KEY");
  if (!lovableKey || !connectionKey) return json(500, { error: "Connexion Firebase non configurée" });
  const headers = { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": connectionKey, "Content-Type": "application/json" };

  const { data: events, error } = await db.rpc("push_claim", { _limit: 50 });
  if (error) return json(500, { error: "Lecture des alertes impossible" });

  let sent = 0, skipped = 0, failed = 0, retried = 0;
  for (const ev of events ?? []) {
    const done: string[] = ev.delivered_devices ?? [];
    try {
      const { data: all, error: devError } = await db.from("push_devices").select("id, token, lang").in("user_id", ev.recipients);
      if (devError) throw new Error("Lecture des téléphones impossible");
      // A retried alert never goes twice to a phone that already got it.
      const devices = (all ?? []).filter((d) => !done.includes(d.id));
      const dead: string[] = [];
      let retry = false, lastError: string | null = null, refused = 0;
      for (let i = 0; i < devices.length; i += 20) {
        const chunk = devices.slice(i, i + 20);
        const results = await Promise.all(chunk.map((d) =>
          send(buildMessage(ev.kind as OutboxKind, ev.payload as OutboxPayload, (d.lang === "en" ? "en" : "fr") as Lang, d.token), headers)));
        results.forEach((r, k) => {
          if (r.outcome === "ok") done.push(chunk[k].id);
          else if (r.outcome === "dead") dead.push(chunk[k].id);
          else { if (r.outcome === "retry") retry = true; else refused++; lastError = r.error ?? lastError; }
        });
      }
      if (dead.length) await db.from("push_devices").delete().in("id", dead);
      const giveUp = retry && ev.attempts >= 5;
      const status = retry && !giveUp ? "pending" : done.length ? "sent" : (giveUp || refused) ? "failed" : "skipped";
      await db.from("push_outbox").update({
        status, delivered_devices: done, last_error: lastError ? String(lastError).slice(0, 300) : null,
        sent_at: status === "pending" ? null : new Date().toISOString(),
      }).eq("id", ev.id);
      if (status === "sent") sent++; else if (status === "skipped") skipped++; else if (status === "pending") retried++; else failed++;
    } catch (e) {
      // Our own failure (database): back to the queue, at most 5 attempts within 24 h.
      const last = ev.attempts >= 5;
      await db.from("push_outbox").update({ status: last ? "failed" : "pending", delivered_devices: done, last_error: (e as Error).message.slice(0, 200) }).eq("id", ev.id);
      if (last) failed++; else retried++;
    }
  }
  return json(200, { sent, skipped, failed, retried });
});
