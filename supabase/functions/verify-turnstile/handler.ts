const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json" },
});

/** Public CAPTCHA verification only: never writes app data or trusts forwarded IP headers. */
export async function verifyTurnstile(req: Request, secret: string | undefined, send: typeof fetch = fetch): Promise<Response> {
  if (req.method !== "POST") return json({ success: false, error: "method_not_allowed" }, 405);
  if (!secret) return json({ success: false, error: "captcha_not_configured" }, 500);
  let token: string;
  try {
    const body = await req.json();
    token = typeof body?.token === "string" ? body.token : "";
  } catch {
    return json({ success: false, error: "invalid_body" }, 400);
  }
  if (!token || token.length > 2048) return json({ success: false, error: "missing_token" }, 400);
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  try {
    const res = await send("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", body: form,
    });
    const data = await res.json();
    if (!data?.success) return json({ success: false, error: "captcha_failed", codes: data?.["error-codes"] ?? [] }, 403);
    return json({ success: true });
  } catch (e) {
    console.error("turnstile verify error", e);
    return json({ success: false, error: "captcha_unreachable" }, 502);
  }
}