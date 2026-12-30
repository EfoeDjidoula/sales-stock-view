import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { useScope } from "@/hooks/useScope";
import type { ClosingChecklist, ClosingSummary } from "@/lib/fiscalClosing";
import type { ClosingDossier } from "@/lib/fiscalClosingExport";

export interface FiscalYear {
  id: string;
  year: number;
  status: "open" | "closed";
  opened_at: string;
  closed_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface FiscalChecklistReport {
  fiscal_id: string;
  year: number;
  status: "open" | "closed";
  checklist: ClosingChecklist;
  summary: ClosingSummary;
  archived: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/** État ouvert/clôturé des exercices de la société et du pays actifs, lisible par tout utilisateur du périmètre. */
export function useFiscalYearStatuses() {
  const { user } = useAuth();
  const { tenantId, countryId } = useScope();
  const { data: fiscalYears = [], isLoading } = useQuery({
    queryKey: ["fiscal-year-statuses", tenantId, countryId],
    queryFn: async () => {
      const { data, error } = await db.rpc("fiscal_year_statuses", { _tenant: tenantId, _country: countryId });
      if (error) throw error;
      return (data ?? []) as Pick<FiscalYear, "year" | "status">[];
    },
    enabled: !!user && !!tenantId && !!countryId,
  });
  return { fiscalYears, isLoading: isLoading && !!user && !!tenantId && !!countryId };
}

/** Checklist de clôture d'un exercice (compteurs en direct, ou situation figée si l'exercice est clôturé). */
export function useFiscalChecklist(fiscalId: string | null) {
  const { tenantId, countryId } = useScope();
  return useQuery({
    queryKey: ["fiscal-checklist", fiscalId, tenantId, countryId],
    queryFn: async () => {
      const { data, error } = await db.rpc("fiscal_year_checklist", { _id: fiscalId, _tenant: tenantId, _country: countryId });
      if (error) throw error;
      return data as FiscalChecklistReport;
    },
    enabled: !!fiscalId && !!tenantId && !!countryId,
    refetchOnWindowFocus: true,
  });
}

export function useFiscalYears() {
  const { user } = useAuth();
  const { scopeQuery, scopeRow, tenantId, countryId } = useScope();
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["fiscal-years"] });
    queryClient.invalidateQueries({ queryKey: ["fiscal-year-statuses"] });
    queryClient.invalidateQueries({ queryKey: ["fiscal-checklist"] });
  };

  const { data: fiscalYears = [], isLoading } = useQuery({
    queryKey: ["fiscal-years", tenantId, countryId],
    queryFn: async () => {
      const { data, error } = await scopeQuery(
        db.from("fiscal_years").select("id,year,status,opened_at,closed_at,created_by,created_at,updated_at")
      ).order("year", { ascending: false });
      if (error) throw error;
      return data as FiscalYear[];
    },
    enabled: !!user && !!tenantId && !!countryId,
  });

  const createFiscalYear = useMutation({
    mutationFn: async (year: number) => {
      const { error } = await db.from("fiscal_years").insert(scopeRow({ year, status: "open", created_by: user!.id }));
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      toast({ title: "Exercice créé", description: "L'exercice comptable a été ouvert avec succès." });
    },
    onError: (error: Error) => {
      const msg = error.message?.includes("duplicate") ? "Un exercice existe déjà pour cette année." : error.message;
      toast({ variant: "destructive", title: "Erreur", description: msg });
    },
  });

  /** Enregistre les confirmations, clôture ou réouvre : la règle est appliquée par le serveur. */
  const fiscalAction = useMutation({
    mutationFn: async (p: { id: string; action: "save" | "close" | "reopen"; checklist?: ClosingChecklist; reason?: string }) => {
      const { data, error } = await db.rpc("fiscal_year_action", {
        _id: p.id, _tenant: tenantId, _country: countryId, _action: p.action,
        _checklist: p.checklist ?? { checked: {}, notes: {} }, _reason: p.reason ?? "",
      });
      if (error) throw error;
      return data as FiscalChecklistReport;
    },
    onSuccess: (_, { action }) => {
      refresh();
      toast({
        title: action === "close" ? "Exercice clôturé" : action === "reopen" ? "Exercice réouvert" : "Checklist enregistrée",
      });
    },
    onError: (error: Error) => {
      refresh();
      toast({ variant: "destructive", title: "Erreur", description: error.message });
    },
  });

  const fetchDossier = async (id: string) => {
    const { data, error } = await db.rpc("fiscal_year_dossier", { _id: id, _tenant: tenantId, _country: countryId });
    if (error) throw error;
    return data as ClosingDossier;
  };

  const deleteFiscalYear = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const { error } = await db.rpc("delete_fiscal_year", { _id: id, _reason: reason });
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      toast({ title: "Exercice supprimé" });
    },
    onError: (error: Error) => {
      toast({ variant: "destructive", title: "Erreur", description: error.message });
    },
  });

  return { fiscalYears, isLoading, createFiscalYear, fiscalAction, fetchDossier, deleteFiscalYear };
}
