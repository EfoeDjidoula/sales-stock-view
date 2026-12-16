import { describe, expect, it } from "vitest";
import { pageTitle } from "./PageMeta";

describe("pageTitle", () => {
  it("appends the company name to the page name", () => {
    expect(pageTitle("Connexion", "YATT & CO ENERGY")).toBe("Connexion — YATT & CO ENERGY");
  });
  it("does not repeat the company name", () => {
    expect(pageTitle("YATT & CO ENERGY", "YATT & CO ENERGY")).toBe("YATT & CO ENERGY");
    expect(pageTitle("", "YATT & CO ENERGY")).toBe("YATT & CO ENERGY");
  });
});
