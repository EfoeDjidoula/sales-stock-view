import { useQuery } from "@tanstack/react-query";
import { customerPlanFits, eligibleCustomerOrders, type CustomerOrderLine } from "@/lib/customerOrders";
import { clientDestinations } from "@/lib/clientSites";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TankerTruckVisualizer } from "./TankerTruckVisualizer";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Line = { compartment_id?: string; position?: number; capacity?: number; product_id: string; qty_litres: string; destination_type: "station" | "client"; station_id: string; client_id: string; stop_order: string; customer_order_line_id?: string };

/** Total planned volume must equal vehicle capacity (sum of compartments, else vehicle capacity). */
export const planTotals = (lines: { qty_litres: string | number }[], capacity: number) => {
  const total = lines.reduce((s, l) => s + (Number(l.qty_litres) || 0), 0);
  return { total, capacity, full: capacity > 0 && total === capacity };
};

interface Props {
  trip: Row | null; onClose: () => void; onSaved: () => void;
  vehicles: Row[]; compartments: Row[]; products: Row[]; drivers: Row[]; stations: Row[]; clients: Row[]; loads: Row[];
  L: (fr: string, en: string) => string;
}

export const LoadPlanDialog = ({ trip, onClose, onSaved, vehicles, compartments, products, drivers, stations, clients, loads, L }: Props) => {
  const vehId = trip ? trip.tanker_id ?? trip.truck_id : null;
  const veh = vehicles.find((v) => v.id === vehId);
  const comps = useMemo(() => compartments.filter((c) => c.vehicle_id === vehId).sort((a, b) => a.position - b.position), [compartments, vehId]);
  const capacity = comps.length ? comps.reduce((s, c) => s + Number(c.capacity_litres), 0) : Number(veh?.capacity_litres ?? 0);

  const orderQuery = useQuery({queryKey:["customer-orders-plan",trip?.tenant_id,trip?.country_id], enabled:!!trip,
    queryFn:async()=>{const r=await db.rpc("b2b_customer_order_overview",{_tenant:trip!.tenant_id,_country:trip!.country_id}); if(r.error)throw new Error(r.error.message);return (r.data??[]) as CustomerOrderLine[];}});
  const [mode, setMode] = useState<"mono" | "mixed">("mono");
  const [monoProduct, setMonoProduct] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [departing, setDeparting] = useState(false);
  const [activeComp, setActiveComp] = useState<number>();

  useEffect(() => {
    if (!trip) return;
    setDeparting(false);
    setActiveComp(undefined);
    const existing = loads.filter((l) => l.trip_id === trip.id);
    const blank = (extra: Partial<Line> = {}): Line => ({ product_id: "", qty_litres: "", destination_type: "station", station_id: "", client_id: "", stop_order: "1", ...extra });
    const fromRow = (l: Row): Partial<Line> => ({ product_id: l.product_id, qty_litres: String(l.qty_litres), destination_type: l.destination_type, station_id: l.station_id ?? "", client_id: l.client_id ?? "", stop_order: String(l.stop_order),customer_order_line_id:l.customer_order_line_id ?? "" });
    if (comps.length) {
      setLines(comps.map((c) => { const e = existing.find((x) => x.compartment_id === c.id); return blank({ compartment_id: c.id, position: c.position, capacity: Number(c.capacity_litres), qty_litres: String(c.capacity_litres), ...(e ? fromRow(e) : {}) }); }));
    } else {
      setLines(existing.length ? existing.map((e) => blank(fromRow(e))) : [blank({ qty_litres: capacity ? String(capacity) : "" })]);
    }
    setMode(trip.load_mode ?? "mono");
    setMonoProduct(existing[0]?.product_id ?? "");
  }, [trip?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const upd = (i: number, patch: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch, ...(patch.client_id !== undefined || patch.product_id !== undefined || patch.destination_type !== undefined ? { customer_order_line_id: "" } : {}) } : l)));
  const { total, full } = planTotals(lines, capacity);
  const plan = lines.map((l) => ({ ...l, product_id: mode === "mono" ? monoProduct : l.product_id }));
  // Existing reservations of this plan are reusable when replacing the plan.
  const orders = (orderQuery.data ?? []).map(o => ({...o,available_litres:Number(o.available_litres)+loads.filter(l=>l.trip_id===trip?.id && l.customer_order_line_id===o.id).reduce((sum,l)=>sum+Number(l.qty_litres),0)}));
  const fitsOrders = customerPlanFits(orders,plan);
  const truck = vehicles.find((v) => v.id === trip?.truck_id);

  const save = async () => {
    const payload = plan;
    if (!fitsOrders) return toast.error(L("Sélectionnez un BC client compatible et respectez son volume libre.","Select a compatible customer PO and respect its available volume."));
    if (payload.some((l) => !l.product_id)) return toast.error(L("Produit manquant", "Missing product"));
    if (payload.some((l) => (l.destination_type === "station" ? !l.station_id : !l.client_id))) return toast.error(L("Destination manquante", "Missing destination"));
    if (!full) return toast.error(L("Le camion doit être chargé à son volume total", "The truck must be loaded to full capacity"));
    setBusy(true);
    const { error } = await db.rpc("logistics_set_loads", { _trip: trip!.id, _mode: mode, _lines: payload });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(L("Plan de chargement enregistré", "Loading plan saved"));
    onSaved();
    setDeparting(true);
    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 150 : 1800;
    window.setTimeout(() => { setDeparting(false); onClose(); }, delay);
  };

  const destinations = new Set(lines.map((l) => (l.destination_type === "station" ? l.station_id : l.client_id)).filter(Boolean)).size;

  return (
    <Dialog open={!!trip} onOpenChange={(o) => { if (!o && !departing) onClose(); }}>
      <DialogContent className="w-[calc(100vw-1rem)] min-w-0 max-w-6xl overflow-x-hidden [&>*]:min-w-0">
        <DialogHeader><DialogTitle>{L("Plan de chargement", "Loading plan")} {trip?.reference} — {veh?.registration ?? "—"}</DialogTitle></DialogHeader>
        {!vehId || capacity <= 0 ? (
          <p className="text-sm text-destructive">{L("Affectez un camion / une citerne avec capacité ou compartiments configurés.", "Assign a truck / tanker with capacity or compartments configured.")}</p>
        ) : (
          <div className="space-y-4 max-h-[65vh] overflow-y-auto">
            <div className="grid md:grid-cols-3 gap-3 items-end">
              <div className="grid gap-1"><Label>{L("Type de chargement", "Load type")}</Label>
                <Select value={mode} onValueChange={(v) => setMode(v as "mono" | "mixed")}><SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="mono">{L("Mono-produit", "Single product")}</SelectItem><SelectItem value="mixed">{L("Produit mixte", "Mixed products")}</SelectItem></SelectContent></Select></div>
              {mode === "mono" && <div className="grid gap-1"><Label>{L("Produit (tout le camion)", "Product (whole truck)")}</Label>
                <Select value={monoProduct} onValueChange={setMonoProduct}><SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                  <SelectContent>{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div>}
              <div className="text-sm">{L("Destinations", "Destinations")} : <b>{destinations}</b></div>
            </div>
            <TankerTruckVisualizer
              registration={truck?.registration ?? veh?.registration ?? "—"}
              trailerRegistration={trip?.tanker_id ? veh?.registration : undefined}
              driverName={drivers.find((driver) => driver.id === trip?.driver_id)?.full_name}
              compartments={plan.map((l, i) => ({
                id: l.compartment_id,
                position: l.position ?? i + 1,
                capacity: Number(l.capacity) || Number(l.qty_litres) || 0,
                qty: l.qty_litres,
                productName: products.find((p) => p.id === l.product_id)?.name,
                destinationName: l.destination_type === "station" ? stations.find((s) => s.id === l.station_id)?.name : clients.find((c) => c.id === l.client_id)?.name,
                stopOrder: l.stop_order,
              }))}
              capacity={capacity}
              departing={departing}
              activeIndex={activeComp}
              L={L}
              onCompartmentClick={(index) => {
                setActiveComp(index);
                document.getElementById(`load-plan-line-${index}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
              }}
            />
            {lines.map((l, i) => (
              <div id={`load-plan-line-${i}`} key={i} className={`grid md:grid-cols-6 gap-2 items-end border rounded-md p-2 transition-colors ${activeComp === i ? "border-ring bg-primary/5" : "border-border/50"}`}>
                <div className="text-sm font-medium">{l.compartment_id ? `${L("Compartiment", "Compartment")} ${l.position}` : `${L("Ligne", "Line")} ${i + 1}`}</div>
                <div className="grid gap-1"><Label className="text-xs">{L("Volume (L)", "Volume (L)")}</Label>
                  <Input type="number" value={l.qty_litres} disabled={!!l.compartment_id} onChange={(e) => upd(i, { qty_litres: e.target.value })} /></div>
                <div className="grid gap-1"><Label className="text-xs">{L("Produit", "Product")}</Label>
                  <Select value={mode === "mono" ? monoProduct : l.product_id} disabled={mode === "mono"} onValueChange={(v) => upd(i, { product_id: v })}><SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div>
                <div className="grid gap-1"><Label className="text-xs">{L("Destination", "Destination")}</Label>
                  <Select value={l.destination_type} onValueChange={(v) => upd(i, { destination_type: v as "station" | "client" })}><SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="station">{L("Station", "Station")}</SelectItem><SelectItem value="client">{L("Client", "Customer")}</SelectItem></SelectContent></Select></div>
                <div className="grid gap-1"><Label className="text-xs">{l.destination_type === "station" ? L("Station", "Station") : L("Client", "Customer")}</Label>
                  {l.destination_type === "station"
                    ? <Select value={l.station_id} onValueChange={(v) => upd(i, { station_id: v })}><SelectTrigger><SelectValue placeholder="—" /></SelectTrigger><SelectContent>{stations.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select>
                    : <Select value={l.client_id} onValueChange={(v) => upd(i, { client_id: v })}><SelectTrigger><SelectValue placeholder="—" /></SelectTrigger><SelectContent>{clientDestinations(clients as { id: string; name: string }[]).map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent></Select>}
                </div>
                {l.destination_type === "client" && <div><Label htmlFor={`load-customer-bc-${i}`}>{L("Bon de commande client","Customer purchase order")}</Label><Select value={l.customer_order_line_id || undefined} onValueChange={v=>upd(i,{customer_order_line_id:v})}><SelectTrigger id={`load-customer-bc-${i}`}><SelectValue placeholder={L("Sélectionner le BC","Select customer PO")}/></SelectTrigger><SelectContent>{eligibleCustomerOrders(orders,l.client_id,mode==="mono"?monoProduct:l.product_id).map(o=><SelectItem key={o.id} value={o.id}>{o.reference}{o.is_global ? " (global)" : ""} · {o.available_litres} L</SelectItem>)}</SelectContent></Select>{orderQuery.error && <p className="text-xs text-destructive">{orderQuery.error.message}</p>}</div>}
                <div className="flex gap-1 items-end">
                  <div className="grid gap-1 flex-1"><Label className="text-xs">{L("Ordre d'arrêt", "Stop #")}</Label><Input type="number" min={1} value={l.stop_order} onChange={(e) => upd(i, { stop_order: e.target.value })} /></div>
                  {!l.compartment_id && lines.length > 1 && <Button size="icon" variant="ghost" onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>}
                </div>
              </div>
            ))}
            {!comps.length && <Button size="sm" variant="outline" onClick={() => setLines([...lines, { product_id: "", qty_litres: String(Math.max(0, capacity - total)), destination_type: "station", station_id: "", client_id: "", stop_order: String(lines.length + 1) }])}><Plus className="h-4 w-4 mr-1" />{L("Ajouter une destination", "Add destination")}</Button>}
            <p className="text-xs text-muted-foreground">{comps.length
              ? L("Chaque compartiment est chargé à sa capacité, avec un produit et une destination.", "Each compartment is loaded to capacity with one product and one destination.")
              : L("Sans compartiments déclarés, répartissez la capacité totale entre destinations.", "Without declared compartments, split total capacity across destinations.")}</p>
          </div>
        )}
        <DialogFooter><Button onClick={save} disabled={busy || departing || !full || !fitsOrders}>{busy && <Loader2 className="h-4 w-4 animate-spin mr-1" />}{departing ? L("Départ vers le dépôt…", "Leaving for the depot…") : L("Enregistrer le plan", "Save plan")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
