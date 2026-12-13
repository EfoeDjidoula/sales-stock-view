import { useEffect, useMemo, useState } from "react";
import { Download, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useScope } from "@/hooks/useScope";
import { useBranding } from "@/hooks/useBranding";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addDays } from "@/lib/reports";
import { readAllScopedRows } from "@/lib/scopedRows";
import { buildGlobalSheet, depotLedgerInputs } from "@/lib/globalStockSheet";
import { GLOBAL_HEADERS, exportGlobalPdf, exportGlobalXlsx, globalSheetRows } from "@/lib/ecapExport";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const today = () => new Date().toISOString().slice(0, 10);
const fmt = (v: string | number) => (typeof v === "number" ? v.toLocaleString("fr-FR", { maximumFractionDigits: 0 }) : v);

/** Fiche globale par produit : stock dépôt début de journée, achats BC, enlèvements BE ventilés par station, stock fin de journée. */
export default function GlobalProductSheet({ refs, reload = 0 }: { refs: Record<string, Row[]>; reload?: number }) {
  const { scopeQuery, tenantId } = useScope();
  const brand = useBranding();
  const [product, setProduct] = useState("");
  const [depot, setDepot] = useState("all");
  const [from, setFrom] = useState(() => addDays(today(), -1));
  const [to, setTo] = useState(() => addDays(today(), -1));
  const [raw, setRaw] = useState<{ movements: Row[]; be: Row[]; loads: Row[]; levels: Row[] } | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => { if (!product && refs.products[0]) setProduct(refs.products[0].id); }, [refs.products, product]);
  useEffect(() => {
    if (!tenantId) return;
    setRaw(null); setErr("");
    Promise.all([
      readAllScopedRows<Row>(() => scopeQuery(db.from("stock_movements").select("*")).eq("location_type", "depot").eq("status", "validated").order("movement_date").order("id")),
      readAllScopedRows<Row>(() => scopeQuery(db.from("depot_lifting_orders").select("id,number,trip_id,logistics_vehicles!depot_lifting_orders_vehicle_id_fkey(registration),logistics_drivers(full_name)")).order("id")),
      readAllScopedRows<Row>(() => scopeQuery(db.from("logistics_trip_loads").select("trip_id,product_id,qty_litres,stations(name),clients(name)")).order("id")),
      readAllScopedRows<Row>(() => scopeQuery(db.from("stock_levels").select("location_type,station_id,depot_id,product_id,theoretical")).order("product_id").order("station_id").order("depot_id")),
    ]).then(([movements,be,loads,levels]) => setRaw({movements,be,loads,levels})).catch((e) => setErr(e.message));
  }, [scopeQuery, tenantId, reload]);

  const calc = useMemo(() => {
    if (!raw || !product || from > to) return null;
    const depName = (id: string) => refs.depots.find((d) => d.id === id)?.name ?? "";
    const inputs = depotLedgerInputs(raw.movements as any,product,depot,depName,(id) => {
      const b = raw.be.find((b) => b.id === id);
      return { truck:b?.logistics_vehicles?.registration ?? "",driver:b?.logistics_drivers?.full_name ?? "",
        stations: b ? raw.loads.filter((l) => l.trip_id===b.trip_id && l.product_id===product).map((l) => ({name:l.stations?.name ?? l.clients?.name ?? "Client",qty:Number(l.qty_litres)})) : [] };
    });
    const depotNow = raw.levels.filter((l) => l.location_type === "depot" && l.product_id === product && (depot === "all" || l.depot_id === depot)).reduce((sum,l) => sum + Number(l.theoretical),0);
    return {sheet:buildGlobalSheet(inputs.purchases,inputs.liftings,from,to),depotNow};
  }, [raw, product, depot, from, to, refs.depots]);
  const days = calc?.sheet ?? [];
  const realStock = useMemo(() => {
    if (!raw || !product) return [];
    const st = new Map<string, number>();
    raw.levels.filter((l) => l.location_type === "station" && l.product_id === product).forEach((l) => st.set(l.station_id, (st.get(l.station_id) ?? 0) + Number(l.theoretical || 0)));
    return [...st].map(([id, q]) => ({ name: refs.stations?.find((s) => s.id === id)?.name ?? "Station", qty: q })).sort((a, b) => a.name.localeCompare(b.name));
  }, [raw, product, refs.stations]);
  const pName = refs.products.find((p) => p.id === product)?.name ?? "";
  const rows = globalSheetRows(days);
  const stations = days.reduce<Record<string, number>>((a, d) => { Object.entries(d.byStation).forEach(([k, v]) => { a[k] = (a[k] ?? 0) + v; }); return a; }, {});
  const valid = from <= to && to <= today() && (to > from ? (new Date(to).getTime() - new Date(from).getTime()) / 864e5 <= 62 : true);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1"><Label>Produit</Label>
          <Select value={product} onValueChange={setProduct}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>{refs.products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1"><Label>Dépôt</Label>
          <Select value={depot} onValueChange={setDepot}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Tous les dépôts</SelectItem>{refs.depots.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1"><Label>Date de début</Label><Input type="date" value={from} max={today()} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="space-y-1"><Label>Date de fin</Label><Input type="date" value={to} max={today()} onChange={(e) => setTo(e.target.value)} /></div>
        <Button variant="secondary" onClick={() => { setFrom(addDays(today(), -1)); setTo(addDays(today(), -1)); }}>Veille (N-1)</Button>
        <div className="flex gap-2 ml-auto">
          <Button variant="outline" className="gap-2" disabled={!days.length || !valid} onClick={() => void exportGlobalXlsx(days, pName, from, to, brand.legalName)}><Download className="w-4 h-4" />Excel</Button>
          <Button variant="outline" className="gap-2" disabled={!days.length || !valid} onClick={() => exportGlobalPdf(days, pName, from, to)}><FileText className="w-4 h-4" />PDF</Button>
        </div>
      </div>
      {!valid ? <p className="text-sm text-muted-foreground">Choisissez une période valide (62 jours max, pas de date future).</p>
        : err ? <p className="text-sm text-destructive">{err}</p>
        : !raw ? <Skeleton className="h-64 w-full" />
        : (<>
          <div className="rounded-md border border-border p-3 space-y-2">
            <div className="text-sm font-semibold">Stock comptable disponible — {pName} (stock initial + entrées − sorties, à ce jour)</div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-md border border-primary/50 bg-primary/10 px-2 py-1">{depot === "all" ? "Dépôts" : refs.depots.find((d) => d.id === depot)?.name} : <b>{fmt(calc?.depotNow ?? 0)} L</b></span>
              {realStock.map((s) => <span key={s.name} className="rounded-md border border-border bg-secondary px-2 py-1">{s.name} : <b>{fmt(s.qty)} L</b></span>)}
              {realStock.length === 0 && <span className="text-muted-foreground">Aucun stock station enregistré pour ce produit.</span>}
            </div>
          </div>
          {Object.keys(stations).length > 0 && (
            <div className="flex flex-wrap gap-2 text-xs">{Object.entries(stations).map(([k, v]) => <span key={k} className="rounded-md border border-border bg-secondary px-2 py-1">{k} : <b>{fmt(v)} L</b></span>)}</div>
          )}
          <div className="overflow-x-auto rounded-md border border-border">
            <Table>
              <TableHeader><TableRow>{GLOBAL_HEADERS.map((h, i) => <TableHead key={h} className={i >= 4 ? "text-right whitespace-nowrap" : "whitespace-nowrap"}>{h}</TableHead>)}</TableRow></TableHeader>
              <TableBody>{rows.map((r, i) => (
                <TableRow key={i} className={r.bold ? "bg-secondary/60 font-semibold" : ""}>
                  {r.cells.map((c, j) => <TableCell key={j} className={`${j >= 4 ? "text-right tabular-nums" : ""} ${j === 1 && String(c).startsWith("  →") ? "pl-8 text-muted-foreground" : ""}`}>{c === "" ? "" : fmt(c)}</TableCell>)}
                </TableRow>))}</TableBody>
            </Table>
          </div>
          <p className="text-xs text-muted-foreground">Stock fin de journée = ouverture + entrées − sorties du registre validé. Les achats autorisés et BE signés sont synchronisés ; une annulation ajoute une compensation. Le stock dépôt acquis n’est pas une jauge physique en station.</p>
        </>)}
    </div>
  );
}
