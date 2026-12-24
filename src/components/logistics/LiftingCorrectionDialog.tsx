import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LockKeyhole, Save } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { correctionError, patchCorrectionLine, type CorrectionLine } from "@/lib/liftingCorrection";
import { customerPlanFits, eligibleCustomerOrders, type CustomerOrderLine } from "@/lib/customerOrders";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
export function LiftingCorrectionDialog({ be, d, onClose, onSaved, L }: { be: Row; d: Record<string, Row[]>; onClose: () => void; onSaved: () => void; L: (fr: string, en: string) => string }) {
  const [original, setOriginal] = useState<CorrectionLine[]>([]);
  const [lines, setLines] = useState<CorrectionLine[]>([]);
  const [locked, setLocked] = useState(new Set<string>());
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [manual, setManual] = useState("");
  const orderQuery = useQuery({ queryKey: ["correction-customer-orders", be.tenant_id, be.country_id, be.trip_id], queryFn: async () => {
    const r = await db.rpc("b2b_customer_order_overview", { _tenant: be.tenant_id, _country: be.country_id });
    if (r.error) throw new Error(r.error.message);
    return (r.data ?? []) as CustomerOrderLine[];
  } });
  useEffect(() => {
    let active = true;
    Promise.all([db.from("logistics_trip_loads").select("*").eq("trip_id", be.trip_id).order("stop_order"), db.from("logistics_load_deliveries").select("load_id").eq("trip_id", be.trip_id), db.from("logistics_discharges").select("load_id").eq("trip_id", be.trip_id)]).then(res => {
      if (!active) return;
      const error = res.find(r => r.error)?.error;
      if (error) { toast.error(error.message); setFailed(true); } else {
        const loaded: CorrectionLine[] = (res[0].data ?? []).map((l: Row) => ({ id: l.id, compartment_id: l.compartment_id, product_id: l.product_id, qty_litres: Number(l.qty_litres), destination_type: l.destination_type, station_id: l.station_id, client_id: l.client_id, stop_order: Number(l.stop_order), customer_order_line_id: l.customer_order_line_id ?? null }));
        setOriginal(loaded); setLines(loaded); setLocked(new Set(res.slice(1).flatMap(r => (r.data ?? []).map((l: Row) => l.load_id))));
      }
      setLoading(false);
    }).catch(() => { if (active) { setFailed(true); setLoading(false); } });
    return () => { active = false; };
  }, [be.trip_id]);
  const caps = new Map<string, number>((d.compartments ?? []).map(c => [c.id, Number(c.capacity_litres)]));
  const orders = (orderQuery.data ?? []).map(o => ({ ...o, available_litres: Number(o.available_litres) + original.filter(l => !locked.has(l.id) && l.customer_order_line_id === o.id).reduce((sum, l) => sum + l.qty_litres, 0) }));
  const orderLines = lines.filter(l => !locked.has(l.id) && l.destination_type === "client" && (!!l.customer_order_line_id || original.some(old => old.id === l.id && (!!old.customer_order_line_id || old.client_id !== l.client_id || old.product_id !== l.product_id || old.destination_type !== l.destination_type))));
  const error = correctionError(original, lines, locked, caps) || (orderLines.length && (orderQuery.isPending || orderQuery.error) ? L("Impossible de vérifier les BC clients pour le moment.", "Customer purchase orders cannot be checked yet.") : !customerPlanFits(orders, orderLines.map(l => ({ ...l, customer_order_line_id: l.customer_order_line_id ?? "" }))) ? L("Sélectionnez un BC compatible disposant du volume nécessaire pour chaque site B2B modifié.", "Select a compatible PO with sufficient volume for each changed B2B site.") : null);
  const update = (index: number, patch: Partial<CorrectionLine>) => setLines(current => current.map((l, i) => i === index ? patchCorrectionLine(l, patch) : l));
  const save = async () => {
    if (error || !manual.trim() || reason.trim().length < 5) return;
    setBusy(true);
    try {
      const result = await db.rpc("depot_lifting_correct_compartments", { _id: be.id, _lines: lines, _reason: reason.trim(), _manual_bl: manual.trim() });
      if (result.error) return toast.error(result.error.message);
      toast.success(L("Compartiments corrigés ; BL rectificatifs à signer", "Compartments corrected; revised delivery notes require signatures"));
      onSaved(); onClose();
    } catch { toast.error(L("Correction non enregistrée", "Correction not saved")); } finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className="w-[calc(100vw-1rem)] max-w-5xl max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>{L("Modifier compartiments", "Edit compartments")} · {be.number}</DialogTitle><DialogDescription>{L("Volumes enlevés par produit conservés. Les BL d’origine et leurs signatures restent archivés ; les BL rectificatifs nécessitent de nouveaux visas.", "Lifted totals per product are preserved. Original delivery notes and signatures remain archived; revised notes require fresh signatures.")}</DialogDescription></DialogHeader>
      {loading ? <Skeleton className="h-40 w-full" /> : failed ? <p className="text-destructive">{L("Impossible de charger le plan ; fermez puis réessayez.", "Cannot load the plan; close and retry.")}</p> : <>
        <div className="flex flex-wrap gap-3 text-sm">{(d.products ?? []).map(p => { const volume = original.filter(l => l.product_id === p.id).reduce((s, l) => s + l.qty_litres, 0); return volume ? <span key={p.id}>{p.name} : <b>{volume.toLocaleString("fr-FR")} L</b></span> : null; })}</div>
        {lines.map((l, i) => {
          const frozen = locked.has(l.id); const comp = (d.compartments ?? []).find(c => c.id === l.compartment_id);
          return <fieldset disabled={frozen || busy} key={l.id} className="grid gap-2 md:grid-cols-5 items-end border-b border-border pb-3 min-w-0">
            <div className="md:col-span-5 flex flex-wrap gap-2 items-center text-sm font-medium">{L("Compartiment", "Compartment")} {comp?.position ?? i + 1} {comp && <span className="text-muted-foreground">· {Number(comp.capacity_litres).toLocaleString("fr-FR")} L max.</span>}{frozen && <Badge variant="secondary"><LockKeyhole className="h-3 w-3 mr-1" />{L("Réception confirmée", "Confirmed reception")}</Badge>}</div>
            <div><Label htmlFor={`correction-qty-${i}`}>{L("Volume BL (L)", "BL volume (L)")}</Label><Input id={`correction-qty-${i}`} type="number" min={1} max={comp?.capacity_litres} value={l.qty_litres} onChange={e => update(i, { qty_litres: Number(e.target.value) })} /></div>
            <div><Label>{L("Produit", "Product")}</Label><Select disabled={frozen || busy} value={l.product_id} onValueChange={v => update(i, { product_id: v })}><SelectTrigger aria-label={`${L("Produit", "Product")} ${i + 1}`}><SelectValue /></SelectTrigger><SelectContent>{(d.products ?? []).map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>{L("Destination", "Destination")}</Label><Select disabled={frozen || busy} value={l.destination_type} onValueChange={v => update(i, { destination_type: v as "station" | "client", station_id: null, client_id: null })}><SelectTrigger aria-label={`${L("Destination", "Destination")} ${i + 1}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="station">Station</SelectItem><SelectItem value="client">B2B</SelectItem></SelectContent></Select></div>
            <div><Label>{L("Site", "Site")}</Label><Select disabled={frozen || busy} value={(l.destination_type === "station" ? l.station_id : l.client_id) ?? ""} onValueChange={v => update(i, l.destination_type === "station" ? { station_id: v, client_id: null } : { client_id: v, station_id: null })}><SelectTrigger aria-label={`${L("Site", "Site")} ${i + 1}`}><SelectValue placeholder="—" /></SelectTrigger><SelectContent>{(d[l.destination_type === "station" ? "stations" : "clients"] ?? []).map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>
            <div><Label htmlFor={`correction-stop-${i}`}>{L("Ordre d’arrêt", "Stop order")}</Label><Input id={`correction-stop-${i}`} type="number" min={1} step={1} value={l.stop_order} onChange={e => update(i, { stop_order: Number(e.target.value) })} /></div>
            {l.destination_type === "client" && <div className="md:col-span-5"><Label>{L("Bon de commande client", "Customer purchase order")}</Label><Select disabled={frozen || busy || orderQuery.isPending || !!orderQuery.error} value={l.customer_order_line_id || ""} onValueChange={v => update(i, { customer_order_line_id: v })}><SelectTrigger aria-label={`${L("Bon de commande client", "Customer purchase order")} ${i + 1}`}><SelectValue placeholder={L("Sélectionner le BC", "Select customer PO")} /></SelectTrigger><SelectContent>{orders.filter(o => o.id === l.customer_order_line_id || eligibleCustomerOrders([o], l.client_id ?? "", l.product_id).length > 0).map(o => <SelectItem key={o.id} value={o.id}>{o.reference}{o.is_global ? " (global)" : ""} · {o.available_litres} L</SelectItem>)}</SelectContent></Select>{orderQuery.error && <p className="text-sm text-destructive">{L("Impossible de charger les BC clients.", "Cannot load customer purchase orders.")}</p>}</div>}
          </fieldset>;
        })}
        {error && <p className="text-sm text-destructive" role="status">{error}</p>}
        <div><Label htmlFor="correction-manual-bl">{L("N° du BL manuel", "Manual delivery note number")}</Label><Input id="correction-manual-bl" value={manual} onChange={e => setManual(e.target.value)} disabled={busy} /></div>
        <div><Label htmlFor="correction-reason">{L("Motif de régularisation", "Correction reason")}</Label><Textarea id="correction-reason" value={reason} onChange={e => setReason(e.target.value)} disabled={busy} /></div>
      </>}
      <DialogFooter><Button variant="outline" onClick={onClose} disabled={busy}>{L("Fermer", "Close")}</Button><Button disabled={loading || failed || busy || !!error || !manual.trim() || reason.trim().length < 5} onClick={save}><Save className="h-4 w-4 mr-2" />{L("Enregistrer la correction", "Save correction")}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
