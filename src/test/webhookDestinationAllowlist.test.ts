import { describe, expect, it, vi } from "vitest";
import { approvedWebhookUrl, postApprovedWebhook } from "../../supabase/functions/api-webhooks/allowlist";

const approved = ["hooks.client.example"];

describe("webhook destination approval", () => {
  it("accepts an exact approved HTTPS host", () => {
    expect(approvedWebhookUrl("https://hooks.client.example/lumatek", approved))
      .toBe("https://hooks.client.example/lumatek");
  });

  it("rejects an unapproved host and does not trust suffix lookalikes", () => {
    expect(approvedWebhookUrl("https://evil.example/lumatek", approved)).toBeNull();
    expect(approvedWebhookUrl("https://hooks.client.example.evil.example/lumatek", approved)).toBeNull();
    expect(approvedWebhookUrl("https://sub.hooks.client.example/lumatek", approved)).toBeNull();
  });

  it("rejects userinfo that makes the real host different from the displayed prefix", () => {
    expect(approvedWebhookUrl("https://hooks.client.example@evil.example/lumatek", approved)).toBeNull();
    expect(approvedWebhookUrl("https://user:password@hooks.client.example/lumatek", approved)).toBeNull();
  });

  it("rejects insecure transport and non-standard ports", () => {
    expect(approvedWebhookUrl("http://hooks.client.example/lumatek", approved)).toBeNull();
    expect(approvedWebhookUrl("https://hooks.client.example:444/lumatek", approved)).toBeNull();
    expect(approvedWebhookUrl("https://hooks.client.example:443/lumatek", approved))
      .toBe("https://hooks.client.example/lumatek");
  });

  it("fails closed for malformed or empty destinations", () => {
    expect(approvedWebhookUrl("", approved)).toBeNull();
    expect(approvedWebhookUrl("not a URL", approved)).toBeNull();
    expect(approvedWebhookUrl("https://hooks.client.example/lumatek", [])).toBeNull();
  });

  it("does not send unapproved data and never follows redirects", async () => {
    const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    expect(await postApprovedWebhook("https://evil.example/hook", approved, { method: "POST", body: "private" }, send)).toBeNull();
    expect(send).not.toHaveBeenCalled();

    await postApprovedWebhook("https://hooks.client.example/hook", approved, { method: "POST", body: "business-event" }, send);
    expect(send).toHaveBeenCalledWith("https://hooks.client.example/hook", expect.objectContaining({ redirect: "manual", body: "business-event" }));
  });
});
