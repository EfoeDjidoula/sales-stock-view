import { describe, it, expect } from "vitest";
import { accountClients, attachableClients, clientDestinationLabel, clientDestinations, clientsBySite, sitesOf } from "./clientSites";

const clients = [
  { id: "s2", name: "Bantè", parent_client_id: "a" },
  { id: "b", name: "High Tech", parent_client_id: null },
  { id: "a", name: "Sogea Satom" },
  { id: "s1", name: "Adounko", parent_client_id: "a" },
];

describe("sites de livraison des clients", () => {
  it("sépare les comptes principaux de leurs sites", () => {
    expect(accountClients(clients).map((c) => c.id)).toEqual(["b", "a"]);
    expect(sitesOf(clients, "a").map((c) => c.id)).toEqual(["s1", "s2"]);
    expect(sitesOf(clients, "b")).toEqual([]);
  });
  it("nomme une destination par son compte puis son site", () => {
    expect(clientDestinationLabel(clients, "s1")).toBe("Sogea Satom — Adounko");
    expect(clientDestinationLabel(clients, "b")).toBe("High Tech");
    expect(clientDestinations(clients).map((d) => d.label)).toEqual(["High Tech", "Sogea Satom", "Sogea Satom — Adounko", "Sogea Satom — Bantè"]);
  });
  it("liste chaque compte suivi de ses sites", () => {
    expect(clientsBySite(clients).map((c) => [c.id, c.isSite, c.siteCount])).toEqual([["b", false, 0], ["a", false, 2], ["s1", true, 0], ["s2", true, 0]]);
  });
  it("ne propose au rattachement que les clients principaux sans site, hors le compte lui-même", () => {
    expect(attachableClients(clients, "a").map((c) => c.id)).toEqual(["b"]);
    expect(attachableClients(clients, "b")).toEqual([]);
  });
  it("garde visible un site dont le compte n'est pas listé", () => {
    expect(clientsBySite([{ id: "x", name: "Orphelin", parent_client_id: "absent" }]).map((c) => c.id)).toEqual(["x"]);
  });
});
