import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PendingTab } from "./StockAnalysisTabs";

vi.mock("@/hooks/useLanguage", () => ({ useLanguage: () => ({ t: (text: string) => text }) }));
vi.mock("@/hooks/useScope", () => {
  const scope = { tenantId: "tenant-test", scopeQuery: vi.fn() };
  return { useScope: () => scope };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/scopedRows", () => ({ readAllScopedRows: () => Promise.resolve([]) }));
vi.mock("./StockEngineModule", () => ({ MOVEMENT_LABEL: {} }));

afterEach(() => vi.restoreAllMocks());

it("requests index history through the same navigation event handled by Index", async () => {
  const openTab = vi.fn();
  window.addEventListener("lumatek:open-tab", openTab);
  try {
    render(<PendingTab refs={{ stations: [], depots: [], tanks: [], products: [] }} reload={0} onChanged={vi.fn()} canValidate={false} />);
    fireEvent.click(await screen.findByRole("button", { name: "Consulter les saisies / Décision N+1" }));
    expect(openTab).toHaveBeenCalledTimes(1);
    expect((openTab.mock.calls[0][0] as CustomEvent<string>).detail).toBe("historique");
  } finally {
    window.removeEventListener("lumatek:open-tab", openTab);
  }
});