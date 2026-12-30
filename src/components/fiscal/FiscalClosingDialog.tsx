import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Download, ExternalLink, Lock, RefreshCw, Save, Unlock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { useScope } from "@/hooks/useScope";
import { useBranding } from "@/hooks/useBranding";
import { useCountry } from "@/hooks/useCountry";
import { useFiscalChecklist, useFiscalYears, type FiscalYear } from "@/hooks/useFiscalYears";
import {
  CLOSING_ITEMS, CLOSING_SECTIONS, MIN_STATION_NOTE, closingBlockers, isBlockingItem, itemCount, normalizeChecklist,
  type ClosingChecklist,
} from "@/lib/fiscalClosing";
import { exportClosingDossier } from "@/lib/fiscalClosingExport";

interface Props {
  fiscalYear: FiscalYear | null;
  canEdit: boolean;
  canExport: boolean;
  onClose: () => void;
}

const openTab = (tab: string) => window.dispatchEvent(new CustomEvent("lumatek:open-tab", { detail: tab }));

export function FiscalClosingDialog({ fiscalYear, canEdit, canExport, onClose }: Props) {
  const { tenantId, countryId, scopeQuery } = useScope();
  const brand = useBranding();
  const { country } = useCountry();
  const { fiscalAction, fetchDossier } = useFiscalYears();
  const report = useFiscalChecklist(fiscalYear?.id ?? null);
  const [draft, setDraft] = useState<ClosingChecklist>({ checked: {}, notes: {} });
  const [stationNote, setStationNote] = useState("");
  const [reason, setReason] = useState("");
  const [exporting, setExporting] = useState(false);

  const { data: products = {} } = useQuery({
    queryKey: ["fiscal-products", tenantId, countryId],
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await scopeQuery((supabase as any).from("petroleum_products").select("id,name"));
      if (error) throw error;
      return Object.fromEntries(((data ?? []) as { id: string; name: string }[]).map((p) => [p.id, p.name]));
    },
    enabled: !!fiscalYear,
  });

  const summary = report.data?.summary;
  const closed = report.data?.status === "closed";
  const stations = summary?.stations_without_entries ?? [];

  // Reprend les confirmations enregistrées à chaque ouverture d'un exercice.
  useEffect(() => {
    if (!report.data) return;
    const saved = normalizeChecklist(report.data.checklist);
    setDraft(saved);
    setStationNote(Object.entries(saved.notes).find(([k]) => k.startsWith("station_"))?.[1] ?? "");
    setReason("");
  }, [report.data?.fiscal_id, report.data?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Une même justification vaut pour toutes les stations sans saisie listées.
  const checklist = useMemo<ClosingChecklist>(() => {
    const notes = Object.fromEntries(Object.entries(draft.notes).filter(([k]) => !k.startsWith("station_")));
    stations.forEach((s) => { notes[`station_${s.id}`] = stationNote.trim(); });
    return { checked: draft.checked, notes };
  }, [draft, stationNote, stations]);

  const blockers = summary && !closed ? closingBlockers(summary, checklist) : [];
  const busy = fiscalAction.isPending;
  const editable = canEdit && !closed;

  const download = async () => {
    if (!fiscalYear) return;
    setExporting(true);
    try {
      await exportClosingDossier(await fetchDossier(fiscalYear.id), { company: brand.companyName ?? "", country: country?.name ?? "", products });
    } catch (e) {
      toast({ variant: "destructive", title: "Erreur", description: (e as Error).message });
    } finally {
      setExporting(false);
    }
  };

  return (
    <Dialog open={!!fiscalYear} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto" data-testid="fiscal-closing-dialog">
        <DialogHeader>
          <DialogTitle>Clôture de l'exercice {fiscalYear?.year}</DialogTitle>
          <DialogDescription>
            <span translate="no">{brand.companyName}{country?.name ? ` — ${country.name}` : ""}</span>
            {" · "}Cette checklist ne concerne que cette société et ce pays.
          </DialogDescription>
        </DialogHeader>

        {report.isLoading ? (
          <div className="flex justify-center py-10"><div className="animate-spin w-6 h-6 border-4 border-primary border-t-transparent rounded-full" /></div>
        ) : report.error || !summary ? (
          <p className="text-destructive text-sm py-6">{(report.error as Error | null)?.message ?? "Checklist indisponible."}</p>
        ) : (
          <div className="space-y-5">
            {closed && (
              <div className="flex items-center gap-2 rounded-md border bg-muted p-3 text-sm">
                <Lock className="w-4 h-4 shrink-0" /> Exercice clôturé : situation figée au moment de la clôture.
              </div>
            )}

            {CLOSING_SECTIONS.map((section) => (
              <section key={section.id} className="space-y-2">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-foreground">{section.id}. {section.label}</h3>
                  <Badge variant={section.blocking ? "destructive" : "secondary"}>{section.blocking ? "Bloquant" : "Information"}</Badge>
                </div>
                <ul className="rounded-md border divide-y">
                  {CLOSING_ITEMS.filter((i) => i.section === section.id).map((item) => {
                    const count = itemCount(summary, item.n);
                    const blocking = isBlockingItem(item);
                    const anomaly = count > 0 && !item.noCount;
                    const key = String(item.n);
                    return (
                      <li key={item.n} className="flex items-center gap-3 p-3" data-testid={`closing-item-${item.n}`}>
                        <Checkbox
                          id={`closing-${item.n}`}
                          checked={!!draft.checked[key]}
                          disabled={!editable || (blocking && anomaly)}
                          onCheckedChange={(v) => setDraft((d) => ({ ...d, checked: { ...d.checked, [key]: v === true } }))}
                        />
                        <label htmlFor={`closing-${item.n}`} className="flex-1 text-sm text-foreground cursor-pointer">
                          <span className="text-muted-foreground mr-1">{item.n}.</span>{item.label}
                          {item.warnOnly && <span className="ml-2 text-xs text-muted-foreground">(avertissement)</span>}
                        </label>
                        {count === 0 ? (
                          <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" aria-label="Aucune anomalie" />
                        ) : (
                          <Badge variant={blocking && anomaly ? "destructive" : "outline"} className="shrink-0">
                            {blocking && anomaly && <AlertTriangle className="w-3 h-3 mr-1" />}{count}
                          </Badge>
                        )}
                        {item.tab && (
                          <Button variant="ghost" size="sm" className="gap-1 shrink-0" onClick={() => { onClose(); openTab(item.tab!); }}>
                            <ExternalLink className="w-3.5 h-3.5" /> Ouvrir
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {section.id === "A" && stations.length > 0 && (
                  <div className="rounded-md border p-3 space-y-2">
                    <p className="text-sm font-medium text-foreground">
                      Stations actives sans saisie dans l'année ({stations.length})
                    </p>
                    <p className="text-xs text-muted-foreground" translate="no">{stations.map((s) => s.name).join(", ")}</p>
                    <Textarea
                      value={stationNote}
                      disabled={!editable}
                      onChange={(e) => setStationNote(e.target.value)}
                      placeholder={`Justification commune (${MIN_STATION_NOTE} caractères minimum) : stations non exploitées, sites de test…`}
                    />
                  </div>
                )}
              </section>
            ))}

            {!closed && blockers.length > 0 && (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm space-y-1" data-testid="closing-blockers">
                <p className="font-semibold text-destructive">Clôture impossible pour l'instant ({blockers.length})</p>
                <ul className="list-disc pl-5 text-foreground">
                  {blockers.slice(0, 8).map((b) => <li key={b}>{b}</li>)}
                </ul>
                {blockers.length > 8 && <p className="text-muted-foreground">… et {blockers.length - 8} autre(s).</p>}
              </div>
            )}

            {closed && canEdit && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground" htmlFor="reopen-reason">Motif de réouverture (10 caractères minimum)</label>
                <Textarea id="reopen-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              {!closed && (
                <Button variant="ghost" className="gap-2" onClick={() => report.refetch()} disabled={report.isFetching}>
                  <RefreshCw className="w-4 h-4" /> Actualiser
                </Button>
              )}
              {canExport && (
                <Button variant="outline" className="gap-2" onClick={download} disabled={exporting}>
                  <Download className="w-4 h-4" /> Dossier de clôture (Excel)
                </Button>
              )}
              {editable && (
                <>
                  <Button variant="outline" className="gap-2" disabled={busy} onClick={() => fiscalAction.mutate({ id: fiscalYear!.id, action: "save", checklist })}>
                    <Save className="w-4 h-4" /> Enregistrer
                  </Button>
                  <Button className="gap-2" disabled={busy || blockers.length > 0} onClick={() => fiscalAction.mutate({ id: fiscalYear!.id, action: "close", checklist })}>
                    <Lock className="w-4 h-4" /> Clôturer l'exercice
                  </Button>
                </>
              )}
              {closed && canEdit && (
                <Button className="gap-2" disabled={busy || reason.trim().length < 10} onClick={() => fiscalAction.mutate({ id: fiscalYear!.id, action: "reopen", reason: reason.trim() })}>
                  <Unlock className="w-4 h-4" /> Réouvrir l'exercice
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
