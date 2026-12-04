import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useScope } from "@/hooks/useScope";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FileDown, Download } from "lucide-react";
import { loadClaimDossier, exportClaimPdf, exportClaimXlsx } from "@/lib/perequationClaimExport";
import { CLAIM_LABEL, claimCanCancel, claimCanSettle, claimNextAction, type ClaimStatus } from "@/lib/perequation";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const db = supabase as any; // eslint-disable-line @typescript-eslint/no-explicit-any
const fmt = (v: number | null | undefined) => v == null ? "—" : Math.round(Number(v)).toLocaleString("fr-FR");
const sign = (v: number) => (v > 0 ? "+" : "") + fmt(v);
const d = (v?: string | null) => (v ? v.slice(0, 10).split("-").reverse().join("/") : "—");
const tone: Record<ClaimStatus, string> = { prepared: "bg-muted text-foreground", submitted: "bg-primary/15 text-primary", validated: "bg-primary/25 text-primary", mandated: "bg-amber-500/15 text-amber-500", settled: "bg-emerald-500/15 text-emerald-500", cancelled: "bg-destructive/15 text-destructive" };

export const PerequationClaims = ({ canEdit, onChanged }: { canEdit: boolean; onChanged: () => void }) => {
  const { tenantId, countryId } = useScope();
  const [claims, setClaims] = useState<Row[]>([]);
  const [events, setEvents] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Row | null>(null);
  const [dlg, setDlg] = useState<{ kind: "settle" | "cancel"; c: Row } | null>(null);
  const [form, setForm] = useState({ amount: "", date: new Date().toISOString().slice(0, 10), reference: "", reason: "" });

  const load = async () => {
    if (!tenantId || !countryId) return;
    setLoading(true);
    const [c, e] = await Promise.all([
      db.from("perequation_claims").select("*").eq("tenant_id", tenantId).eq("country_id", countryId).order("created_at", { ascending: false }),
      db.from("perequation_claim_events").select("*").eq("tenant_id", tenantId).eq("country_id", countryId).order("created_at"),
    ]);
    setLoading(false);
    if (c.error || e.error) return toast({ variant: "destructive", title: "Erreur", description: "Impossible de charger les réclamations." });
    setClaims(c.data ?? []); setEvents(e.data ?? []);
  };
  useEffect(() => { load(); }, [tenantId, countryId]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (action: string, data: Row) => {
    setBusy(true);
    const { error } = await db.rpc("perequation_claim_action", { _action: action, _data: data });
    setBusy(false);
    if (error) { toast({ variant: "destructive", title: "Erreur", description: error.message }); return false; }
    toast({ title: "Réclamation mise à jour" }); await load(); onChanged(); return true;
  };
  const confirmDlg = async () => {
    if (!dlg) return;
    const ok = dlg.kind === "settle"
      ? await act("settle", { id: dlg.c.id, amount: Number(form.amount), date: form.date, reference: form.reference })
      : await act("cancel", { id: dlg.c.id, reason: form.reason });
    if (ok) setDlg(null);
  };

  const dossier = async (c: Row, kind: "pdf" | "xlsx") => {
    setBusy(true);
    try {
      const x = await loadClaimDossier(c);
      const { data: t } = await db.from("tenants").select("name").eq("id", c.tenant_id).maybeSingle();
      if (kind === "pdf") await exportClaimPdf(c, x, { company: t?.name }); else await exportClaimXlsx(c, x);
    } catch (e) { toast({ variant: "destructive", title: "Dossier indisponible", description: (e as Error).message }); }
    finally { setBusy(false); }
  };

  const active = claims.filter((c) => !["settled", "cancelled"].includes(c.status));
  const open$ = active.reduce((s, c) => s + Number(c.differential_amount), 0);
  const settled = claims.filter((c) => c.status === "settled").reduce((s, c) => s + Number(c.settled_amount ?? 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Card className="glass-card"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Réclamations en cours</p><p className="text-2xl font-bold">{active.length}</p></CardContent></Card>
        <Card className="glass-card"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Différentiel en attente (FCFA)</p><p className={`text-2xl font-bold ${open$ > 0 ? "text-destructive" : open$ < 0 ? "text-success" : ""}`}>{sign(open$)}</p></CardContent></Card>
        <Card className="glass-card"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Montants soldés (FCFA)</p><p className="text-2xl font-bold">{fmt(settled)}</p></CardContent></Card>
      </div>
      <Card className="glass-card">
        <CardHeader className="pb-2"><CardTitle className="text-base">Suivi des réclamations auprès de la Caisse</CardTitle>
          <p className="text-xs text-muted-foreground">Créez une réclamation depuis le bordereau automatique. Différentiel négatif (vert) = à recevoir de la Caisse ; positif (rouge) = à reverser.</p></CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader><TableRow>
              <TableHead>N°</TableHead><TableHead>Période</TableHead><TableHead className="text-right">Lignes</TableHead><TableHead className="text-right">Volume (L)</TableHead>
              <TableHead className="text-right">Provision</TableHead><TableHead className="text-right">Collectée</TableHead><TableHead className="text-right">Différentiel</TableHead>
              <TableHead>Statut</TableHead><TableHead className="text-right">Réglé</TableHead><TableHead>Actions</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {loading && <TableRow><TableCell colSpan={10} className="text-center text-muted-foreground py-6">Chargement…</TableCell></TableRow>}
              {!loading && claims.length === 0 && <TableRow><TableCell colSpan={10} className="text-center text-muted-foreground py-6">Aucune réclamation pour l'instant.</TableCell></TableRow>}
              {claims.map((c) => { const st = c.status as ClaimStatus; const nx = claimNextAction(st); const df = Number(c.differential_amount); return (
                <TableRow key={c.id}>
                  <TableCell className="font-medium whitespace-nowrap"><button className="underline-offset-2 hover:underline" onClick={() => setOpen(c)}>{c.number}</button></TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{d(c.period_from)} → {d(c.period_to)}</TableCell>
                  <TableCell className="text-right">{c.lines_count}</TableCell>
                  <TableCell className="text-right">{fmt(c.volume_liters)}</TableCell>
                  <TableCell className="text-right">{fmt(c.provision_amount)}</TableCell>
                  <TableCell className="text-right">{fmt(c.collected_amount)}</TableCell>
                  <TableCell className={`text-right font-semibold ${df > 0 ? "text-destructive" : df < 0 ? "text-success" : ""}`}>{sign(df)}</TableCell>
                  <TableCell><Badge className={tone[st]}>{CLAIM_LABEL[st]}</Badge></TableCell>
                  <TableCell className="text-right whitespace-nowrap text-xs">{c.settled_amount != null ? `${fmt(c.settled_amount)} · ${d(c.settled_date)}` : "—"}</TableCell>
                  <TableCell className="whitespace-nowrap space-x-1">
                    <Button size="sm" variant="ghost" title="Dossier PDF pour la Caisse" aria-label={`Dossier PDF ${c.number}`} disabled={busy} onClick={() => dossier(c, "pdf")}><FileDown className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" title="Dossier Excel" aria-label={`Dossier Excel ${c.number}`} disabled={busy} onClick={() => dossier(c, "xlsx")}><Download className="h-4 w-4" /></Button>
                    {canEdit && nx && <Button size="sm" variant="outline" disabled={busy} onClick={() => act(nx.action, { id: c.id })}>{nx.label}</Button>}
                    {canEdit && claimCanSettle(st) && <Button size="sm" disabled={busy} onClick={() => { setForm({ ...form, amount: String(Math.abs(df)), reference: "", reason: "" }); setDlg({ kind: "settle", c }); }}>Solder</Button>}
                    {canEdit && claimCanCancel(st) && <Button size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={() => { setForm({ ...form, reason: "" }); setDlg({ kind: "cancel", c }); }}>Annuler</Button>}
                  </TableCell>
                </TableRow>); })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!dlg} onOpenChange={(o) => { if (!o) setDlg(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{dlg?.kind === "settle" ? `Solder ${dlg?.c.number}` : `Annuler ${dlg?.c.number}`}</DialogTitle></DialogHeader>
          {dlg?.kind === "settle" ? (
            <div className="space-y-3">
              <div className="space-y-1"><Label>Montant réellement {Number(dlg.c.differential_amount) > 0 ? "reversé" : "encaissé"} (FCFA)</Label><Input type="number" min={0} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
              <div className="space-y-1"><Label>Date du règlement</Label><Input type="date" max={new Date().toISOString().slice(0, 10)} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
              <div className="space-y-1"><Label>Référence (virement, chèque, mandat)</Label><Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></div>
            </div>
          ) : (
            <div className="space-y-2"><p className="text-sm text-muted-foreground">Les lignes redeviennent « à recouvrer » et pourront être réclamées à nouveau.</p>
              <Textarea placeholder="Motif de l'annulation (obligatoire)" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDlg(null)}>Fermer</Button>
            <Button disabled={busy || (dlg?.kind === "settle" ? form.amount === "" || Number(form.amount) < 0 || !form.date : !form.reason.trim())} variant={dlg?.kind === "cancel" ? "destructive" : "default"} onClick={confirmDlg}>Confirmer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!open} onOpenChange={(o) => { if (!o) setOpen(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Historique {open?.number}</DialogTitle></DialogHeader>
          <ul className="space-y-2 text-sm max-h-80 overflow-y-auto">
            {events.filter((e) => e.claim_id === open?.id).map((e) => (
              <li key={e.id} className="border-l-2 border-primary pl-3">
                <p className="font-medium">{e.to_status ? CLAIM_LABEL[e.to_status as ClaimStatus] : e.action} · {new Date(e.created_at).toLocaleString("fr-FR")}</p>
                <p className="text-xs text-muted-foreground">{e.author_name ?? "—"}{e.reason ? ` — ${e.reason}` : ""}{e.data?.amount != null ? ` — ${fmt(e.data.amount)} FCFA` : ""}{e.data?.reference ? ` — réf. ${e.data.reference}` : ""}</p>
              </li>))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
};
