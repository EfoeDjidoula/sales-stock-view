import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FiscalClosingDialog } from "./FiscalClosingDialog";
import { FiscalYearModule } from "./FiscalYearModule";
import { CLOSING_ITEMS, isBlockingItem, type ClosingChecklist, type ClosingSummary } from "@/lib/fiscalClosing";
import type { FiscalYear } from "@/hooks/useFiscalYears";

const mockState = vi.hoisted(() => ({
  countryId: "country-bj",
  mutate: vi.fn(),
  years: {} as Record<string, unknown[]>,
  reports: {} as Record<string, unknown>,
}));

vi.mock("@/hooks/useScope", () => ({
  useScope: () => ({
    tenantId: "tenant-test",
    countryId: mockState.countryId,
    scopeQuery: (query: unknown) => query,
    scopeRow: (row: unknown) => row,
  }),
}));

vi.mock("@/hooks/useCountry", () => ({
  useCountry: () => ({
    country: { name: mockState.countryId === "country-bj" ? "Bénin" : "Togo" },
  }),
}));

vi.mock("@/hooks/useBranding", () => ({
  useBranding: () => ({ companyName: "Société Test" }),
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    can: (module: string, action?: string) =>
      module === "fiscal_years" && (action === "edit" || action === "export"),
  }),
}));

vi.mock("@/hooks/usePlatformAdmin", () => ({
  usePlatformAdmin: () => ({ isPlatformAdmin: false }),
}));

vi.mock("@/hooks/useFiscalYears", () => ({
  useFiscalYears: () => ({
    fiscalYears: mockState.years[mockState.countryId] ?? [],
    isLoading: false,
    createFiscalYear: { mutate: vi.fn(), isPending: false },
    deleteFiscalYear: { mutate: vi.fn(), isPending: false },
    fiscalAction: { mutate: mockState.mutate, isPending: false },
    fetchDossier: vi.fn(),
  }),
  useFiscalChecklist: (fiscalId: string | null) => ({
    data: fiscalId ? mockState.reports[mockState.countryId] ?? null : null,
    isLoading: false,
    isFetching: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => Promise.resolve({ data: [], error: null }),
    }),
  },
}));

vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
vi.mock("@/lib/fiscalClosingExport", () => ({ exportClosingDossier: vi.fn() }));

const makeYear = (id: string, status: "open" | "closed"): FiscalYear => ({
  id,
  year: 2026,
  status,
  opened_at: "2026-01-01T00:00:00Z",
  closed_at: status === "closed" ? "2027-01-02T00:00:00Z" : null,
  created_by: "user-test",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
});

const cleanSummary = (overrides: Partial<ClosingSummary> = {}): ClosingSummary => ({
  counts: {},
  stations_without_entries: [],
  end_reached: true,
  ...overrides,
});

const allBlockingChecked = (): ClosingChecklist => ({
  checked: Object.fromEntries(CLOSING_ITEMS.filter(isBlockingItem).map((item) => [String(item.n), true])),
  notes: {},
});

const makeReport = (
  fiscalYear: FiscalYear,
  summary: ClosingSummary,
  checklist: ClosingChecklist = { checked: {}, notes: {} },
) => ({
  fiscal_id: fiscalYear.id,
  year: fiscalYear.year,
  status: fiscalYear.status,
  checklist,
  summary,
  archived: fiscalYear.status === "closed",
});

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

const renderDialog = (fiscalYear: FiscalYear, onClose = vi.fn()) => {
  const queryClient = client();
  render(
    <QueryClientProvider client={queryClient}>
      <FiscalClosingDialog fiscalYear={fiscalYear} canEdit canExport={false} onClose={onClose} />
    </QueryClientProvider>,
  );
  return onClose;
};

describe("écran de clôture annuelle", () => {
  beforeEach(() => {
    mockState.countryId = "country-bj";
    mockState.mutate.mockClear();
    mockState.years = {};
    mockState.reports = {};
  });

  afterEach(() => cleanup());

  it("affiche les 29 points, bloque les anomalies et laisse le point 13 en avertissement", () => {
    const fiscalYear = makeYear("fy-bj-open", "open");
    mockState.reports["country-bj"] = makeReport(
      fiscalYear,
      cleanSummary({
        counts: { "2": 3, "13": 269, "21": 4 },
        stations_without_entries: [{ id: "station-1", name: "Station Test" }],
      }),
    );

    renderDialog(fiscalYear);

    expect(screen.getByTestId("fiscal-closing-dialog")).toHaveTextContent("Société Test — Bénin");
    expect(screen.getAllByTestId(/^closing-item-/)).toHaveLength(29);
    expect(screen.getByTestId("closing-blockers")).toHaveTextContent("Point 2");
    expect(screen.getByRole("button", { name: "Clôturer l'exercice" })).toBeDisabled();
    expect(within(screen.getByTestId("closing-item-2")).getByRole("checkbox")).toBeDisabled();

    const warning = screen.getByTestId("closing-item-13");
    expect(warning).toHaveTextContent("(avertissement)");
    expect(warning).toHaveTextContent("269");
    expect(within(warning).getByRole("checkbox")).toBeEnabled();
    expect(mockState.mutate).not.toHaveBeenCalled();
  });

  it("ouvre un lien de correction sans enregistrer ni clôturer", () => {
    const fiscalYear = makeYear("fy-bj-open", "open");
    mockState.reports["country-bj"] = makeReport(
      fiscalYear,
      cleanSummary({ counts: { "2": 1 } }),
    );
    const onClose = renderDialog(fiscalYear);
    const openTab = vi.fn();
    window.addEventListener("lumatek:open-tab", openTab);

    fireEvent.click(within(screen.getByTestId("closing-item-2")).getByRole("button", { name: "Ouvrir" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(openTab).toHaveBeenCalledTimes(1);
    expect((openTab.mock.calls[0][0] as CustomEvent).detail).toBe("historique");
    expect(mockState.mutate).not.toHaveBeenCalled();
    window.removeEventListener("lumatek:open-tab", openTab);
  });

  it("garde l'exercice d'un autre pays ouvert quand le premier pays est clôturé", async () => {
    const closedBenin = makeYear("fy-bj-closed", "closed");
    const openTogo = makeYear("fy-tg-open", "open");
    mockState.years = {
      "country-bj": [closedBenin],
      "country-tg": [openTogo],
    };
    mockState.reports = {
      "country-bj": makeReport(closedBenin, cleanSummary()),
      "country-tg": makeReport(openTogo, cleanSummary(), allBlockingChecked()),
    };

    const queryClient = client();
    const module = () => (
      <QueryClientProvider client={queryClient}>
        <FiscalYearModule />
      </QueryClientProvider>
    );
    const view = render(module());

    expect(screen.getByText("Clôturé", { exact: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dossier / Réouvrir" }));
    expect(await screen.findByTestId("fiscal-closing-dialog")).toHaveTextContent("Société Test — Bénin");
    expect(screen.getByTestId("fiscal-closing-dialog")).toHaveTextContent("Exercice clôturé");

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByTestId("fiscal-closing-dialog")).not.toBeInTheDocument());

    mockState.countryId = "country-tg";
    view.rerender(module());

    expect(screen.getByText("Ouvert", { exact: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Checklist de clôture" }));
    const dialog = await screen.findByTestId("fiscal-closing-dialog");
    expect(dialog).toHaveTextContent("Société Test — Togo");
    expect(dialog).not.toHaveTextContent("Exercice clôturé");
    expect(screen.getByRole("button", { name: "Clôturer l'exercice" })).toBeEnabled();
    expect(mockState.mutate).not.toHaveBeenCalled();
  });
});
