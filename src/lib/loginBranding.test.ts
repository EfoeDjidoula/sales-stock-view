import { beforeEach, describe, expect, it, vi } from "vitest";
import { loginLogo, loginWorkspaceId, logoutWelcomeUrl, rememberLoginWorkspace, resolveLoginWorkspace } from "./loginBranding";

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  });
});

describe("login workspace identity", () => {
  it("uses the exact workspace in the shared link", () => {
    expect(loginWorkspaceId("c58205dd-0099-4c98-afaf-2f15b9a4aeff"))
      .toBe("c58205dd-0099-4c98-afaf-2f15b9a4aeff");
    expect(loginWorkspaceId("all")).toBeNull();
    expect(loginWorkspaceId(null)).toBeNull();
  });
  it("uses the selected client's logo, not the platform logo", () => {
    expect(loginLogo({ name: "Client", logo_url: "data:image/png;base64,client" }, "official"))
      .toBe("data:image/png;base64,client");
  });
  it("uses the official platform logo in the platform space", () => {
    expect(loginLogo({ name: "LUMATEK TECHNOLOGY", logo_url: "old" }, "official")).toBe("official");
    expect(loginLogo(null, "official")).toBe("official");
  });
  it("does not substitute another company's logo when a client has none", () => {
    expect(loginLogo({ name: "Autre client", logo_url: null }, "official")).toBeNull();
  });
  it("retains the last client's workspace after logout and a bare welcome visit", () => {
    const client = "c58205dd-0099-4c98-afaf-2f15b9a4aeff";
    rememberLoginWorkspace(client);
    expect(logoutWelcomeUrl(null)).toBe(`/auth?tenant=${client}`);
    expect(resolveLoginWorkspace(null)).toBe(client);
  });
  it("replaces the client identity after using the LUMATEK space", () => {
    rememberLoginWorkspace("c58205dd-0099-4c98-afaf-2f15b9a4aeff");
    rememberLoginWorkspace("4f64e886-ad49-4b58-afa4-3045d0c64b7c");
    expect(resolveLoginWorkspace(null)).toBe("4f64e886-ad49-4b58-afa4-3045d0c64b7c");
  });
  it("gives an explicit workspace link priority over the remembered identity", () => {
    rememberLoginWorkspace("c58205dd-0099-4c98-afaf-2f15b9a4aeff");
    expect(logoutWelcomeUrl("4f64e886-ad49-4b58-afa4-3045d0c64b7c"))
      .toBe("/auth?tenant=4f64e886-ad49-4b58-afa4-3045d0c64b7c");
  });
  it("does not break the welcome page when browser storage is disabled", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } });
    expect(() => rememberLoginWorkspace("c58205dd-0099-4c98-afaf-2f15b9a4aeff")).not.toThrow();
    expect(logoutWelcomeUrl(null)).toBe("/auth");
    expect(logoutWelcomeUrl("4f64e886-ad49-4b58-afa4-3045d0c64b7c"))
      .toBe("/auth?tenant=4f64e886-ad49-4b58-afa4-3045d0c64b7c");
  });
  it("never stores malformed workspace identifiers", () => {
    rememberLoginWorkspace("not-an-id");
    expect(resolveLoginWorkspace(null)).toBeNull();
  });
});
import { hostWorkspaceSlug } from "./loginBranding";
describe("hostWorkspaceSlug", () => {
  it("reads the workspace from a client subdomain", () => {
    expect(hostWorkspaceSlug("yatt.lumatek-tech.com")).toBe("yatt");
    expect(hostWorkspaceSlug("YATT.lumatek-tech.com")).toBe("yatt");
  });
  it("ignores the root, reserved and foreign hosts", () => {
    expect(hostWorkspaceSlug("lumatek-tech.com")).toBeNull();
    expect(hostWorkspaceSlug("app.lumatek-tech.com")).toBeNull();
    expect(hostWorkspaceSlug("www.lumatek-tech.com")).toBeNull();
    expect(hostWorkspaceSlug("a.b.lumatek-tech.com")).toBeNull();
    expect(hostWorkspaceSlug("yatt.lumatek-tech.com.evil.io")).toBeNull();
    expect(hostWorkspaceSlug("localhost")).toBeNull();
  });
});
