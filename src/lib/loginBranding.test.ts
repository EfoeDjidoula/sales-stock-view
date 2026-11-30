import { describe, expect, it } from "vitest";
import { loginLogo, loginWorkspaceId } from "./loginBranding";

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
});