import { describe, expect, it, vi } from "vitest";
import { verifyTurnstile } from "../../supabase/functions/verify-turnstile/handler";

describe("public CAPTCHA verification", () => {
  it("rejects invalid tokens without any outbound operation", async () => {
    const send = vi.fn();
    const response = await verifyTurnstile(new Request("https://app.test", { method: "POST", body: JSON.stringify({ token: "" }) }), "test-only-secret", send);
    expect(response.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });
  it("cannot target another visitor through forged IP headers", async () => {
    const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true })));
    const response = await verifyTurnstile(new Request("https://app.test", {
      method: "POST", headers: { "cf-connecting-ip": "victim", "x-forwarded-for": "victim" }, body: JSON.stringify({ token: "valid-token" }),
    }), "test-only-secret", send);
    expect(response.status).toBe(200);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    const form = send.mock.calls[0][1].body as FormData;
    expect(Array.from(form.keys())).toEqual(["secret", "response"]);
    expect(form.get("response")).toBe("valid-token");
  });
  it("still refuses a CAPTCHA rejected by the verifier", async () => {
    const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false })));
    const response = await verifyTurnstile(new Request("https://app.test", { method: "POST", body: JSON.stringify({ token: "invalid-token" }) }), "test-only-secret", send);
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ success: false });
  });
});