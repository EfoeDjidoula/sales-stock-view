import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { reportingRange } from "@/lib/reportingPeriod";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/hooks/useTenant";
import { useCountry } from "@/hooks/useCountry";
import { useLanguage } from "@/hooks/useLanguage";
import { fallbackFuelPrices } from "@/config/prices";
import { priceResolver } from "@/lib/ecap";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CommandB2B } from "./CommandB2B";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import {
  AlertTriangle, ShieldAlert, Banknote, ChevronRight, Droplets, Fuel, LifeBuoy, MapPin, Package, Truck, TrendingDown, TrendingUp, Activity, Scale,
} from "lucide-react";

type Health = "green" | "orange" | "red";
type PeriodKey = "day" | "today" | "7d" | "30d" | "month";
const OPEN_SUPPLY = ["submitted", "approved", "ordered", "loaded", "in_transit", "delivered"];
const VAR_TOL = 0.005;

const fmt = (n: number) => Math.round(n).toLocaleString("fr-FR");
const HEALTH_CLS: Record<Health, string> = {
  green: "border-success/40 bg-success/10 text-success",
  orange: "border-warning/40 bg-warning/10 text-warning",
  red: "border-destructive/50 bg-destructive/10 text-destructive",
};
const HEALTH_LABEL: Record<Health, string> = { green: "Normal", orange: "Surveillance", red: "Critique" };

export function CommandCenter() {
  const { tenantId, tenants } = useTenant() as any;
  const { countries, countryId } = useCountry();
  const { t } = useLanguage();
  const [period, setPeriod] = useState<PeriodKey>("day");
  const [countryF, setCountryF] = useState<string>(countries.length > 1 ? "all" : countryId ?? "all");
  const [stationF, setStationF] = useState("all");
  const [productF, setProductF] = useState("all");
  const [drill, setDrill] = useState<{ country?: string; zone?: string; station?: string }>({});

  // Périmètre autorisé : uniquement les pays de l'espace de travail (RLS en plus côté serveur)
  const allowed = useMemo(() => countries.map((c) => c.id), [countries]);
  const scope = useMemo(() => {
    const c = drill.country ?? (countryF !== "all" ? countryF : null);
    return c && allowed.includes(c) ? [c] : allowed;
  }, [countryF, drill.country, allowed]);
  const r = reportingRange(period);
  const salesDate = r.end;
  const [includePending, setIncludePending] = useState(false);
  const today = format(new Date(), "yyyy-MM-dd");

  const q = useQuery({
    queryKey: ["command-center", tenantId, scope, r.start, r.end],
    enabled: !!tenantId && scope.length > 0,
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const sb = supabase as any;
      const base = (t: string, cols: string) => sb.from(t).select(cols).eq("tenant_id", tenantId).in("country_id", scope);
      const [st, zn, pr, tk, pu, lv, cl, cs, ie, sp, ti, rc, hc, ps] = await Promise.all([
        base("stations", "id,name,location,country_id,zone_id,status"),
        base("perequation_zones", "id,name"),
        base("petroleum_products", "id,name,code,color"),
        base("tanks", "id,name,station_id,product_id,product_type,capacity_liters,status"),
        base("pumps", "id,name,station_id,tank_id,product_id,status"),
        base("stock_levels", "tank_id,station_id,product_id,location_type,theoretical,physical,variance,alert_level,capacity"),
        base("daily_closures", "id,station_id,closure_date,status,total_amount,total_volume").gte("closure_date", r.start).lte("closure_date", r.end).neq("status", "rejected"),
        base("closure_sales", "closure_id,product_id,tank_id,volume,amount,daily_closures!inner(closure_date)").gte("daily_closures.closure_date", r.start).lte("daily_closures.closure_date", r.end).range(0, 9999),
        base("index_entries", "station_id,entry_date,total_super_liters,total_gasoil_liters,status").gte("entry_date", r.start).lte("entry_date", r.end),
        base("supply_requests", "id,reference,station_id,status,qty_requested,qty_approved,qty_loaded,product_id").in("status", OPEN_SUPPLY),
        base("support_tickets", "id,ticket_number,subject,priority,status,station_id").not("status", "in", "(resolved,closed)"),
        base("reconciliations", "station_id,recon_date,result,workflow,value_variance").gte("recon_date", r.start).lte("recon_date", r.end),
        base("hse_nonconformities", "id,station_id,title,due_on,status").eq("severity", "critical").neq("status", "closed"),
        base("price_structures", "country_id,effective_date,super_price,gasoil_price").eq("is_active", true),
      ]);
      const err = [st, zn, pr, tk, pu, lv, cl, cs, ie, sp].find((x) => x.error);
      if (err) throw err.error;
      return {
        stations: st.data as any[], zones: zn.data as any[], products: pr.data as any[], tanks: tk.data as any[], pumps: pu.data as any[],
        levels: lv.data as any[], closures: cl.data as any[], closureSales: cs.data as any[], entries: ie.data as any[],
        supplies: sp.data as any[], tickets: ti.data as any[], recons: (rc.error ? [] : rc.data) as any[], hse: (hc.error ? [] : hc.data) as any[],
        priceStructures: (ps.error ? [] : ps.data) as any[],
      };
    },
  });

  const d = q.data;
  const pendingCount = useMemo(() => (d?.entries ?? []).filter((e: any) => e.status !== "valide").length, [d]);
  const view = useMemo(() => {
    if (!d) return null;
    const prodById = new Map(d.products.map((p) => [p.id, p]));
    const prodKind = (id?: string | null) => {
      const p: any = id ? prodById.get(id) : null;
      const s = `${p?.code ?? ""} ${p?.name ?? ""}`.toLowerCase();
      return s.includes("gas") || s.includes("diesel") ? "gasoil" : s.includes("sup") || s.includes("ess") ? "super" : null;
    };
    const selKind = productF === "all" ? null : prodKind(productF);
    let stations = d.stations.filter((s) => s.status !== "inactive");
    if (drill.zone) stations = stations.filter((s) => (s.zone_id ?? "none") === drill.zone);
    if (stationF !== "all") stations = stations.filter((s) => s.id === stationF);
    if (drill.station) stations = stations.filter((s) => s.id === drill.station);
    const ids = new Set(stations.map((s) => s.id));

    // Ventes : clôtures (hors rejetées) puis saisies d'index pour les jours sans clôture
    const agg = new Map<string, { amt: number; vol: number; amtDay: number }>();
    const byDay = new Map<string, { amt: number; vol: number }>();
    const add = (sid: string, date: string, amt: number, vol: number) => {
      if (!ids.has(sid)) return;
      const dd = byDay.get(date) ?? { amt: 0, vol: 0 }; dd.amt += amt; dd.vol += vol; byDay.set(date, dd);
      const a = agg.get(sid) ?? { amt: 0, vol: 0, amtDay: 0 };
      a.amt += amt; a.vol += vol; if (date === salesDate) a.amtDay += amt;
      agg.set(sid, a);
    };
    const volByProd = new Map<string, number>();
    const pname = (id?: string | null) => (id ? (prodById.get(id) as any)?.name : null) ?? "Autre";
    const kindName = (k: "super" | "gasoil") => (d.products.find((p) => prodKind(p.id) === k) as any)?.name ?? (k === "super" ? "Super" : "Gasoil");
    const addVol = (sid: string, label: string, v: number) => { if (ids.has(sid) && v) volByProd.set(label, (volByProd.get(label) ?? 0) + v); };
    const closureKey = new Set<string>();
    const closureById = new Map(d.closures.map((c) => [c.id, c]));
    const linesByClosure = new Map<string, any[]>();
    d.closureSales.forEach((l) => { if (closureById.has(l.closure_id)) linesByClosure.set(l.closure_id, [...(linesByClosure.get(l.closure_id) ?? []), l]); });
    d.closures.forEach((c) => {
      closureKey.add(`${c.station_id}|${c.closure_date}`);
      (linesByClosure.get(c.id) ?? []).filter((l) => productF === "all" || l.product_id === productF).forEach((l) => addVol(c.station_id, pname(l.product_id), Number(l.volume) || 0));
      if (productF === "all") add(c.station_id, c.closure_date, Number(c.total_amount), Number(c.total_volume));
      else (linesByClosure.get(c.id) ?? []).filter((l) => l.product_id === productF).forEach((l) => add(c.station_id, c.closure_date, Number(l.amount), Number(l.volume)));
    });
    // Prix de vente du pays de la station : structure active en vigueur à la date,
    // repli historique uniquement pour le Bénin (jamais pour un autre pays).
    const stCountry = new Map(d.stations.map((s) => [s.id, s.country_id]));
    const priceFns = new Map<string, (date: string, fuel: "super" | "gasoil") => number>();
    const priceOf = (sid: string, date: string, fuel: "super" | "gasoil") => {
      const cid = stCountry.get(sid) ?? "";
      let fn = priceFns.get(cid);
      if (!fn) {
        fn = priceResolver(
          (d.priceStructures ?? []).filter((p) => (p.country_id ?? "") === cid),
          fallbackFuelPrices(countries.find((c) => c.id === cid)?.iso_code)
        );
        priceFns.set(cid, fn);
      }
      return fn(date, fuel);
    };
    d.entries.forEach((e) => {
      if (!includePending && e.status !== "valide") return;
      if (closureKey.has(`${e.station_id}|${e.entry_date}`)) return;
      const s = Math.max(0, Number(e.total_super_liters) || 0), g = Math.max(0, Number(e.total_gasoil_liters) || 0);
      const vs = selKind === "gasoil" ? 0 : s, vg = selKind === "super" ? 0 : g;
      if (productF !== "all" && !selKind) return;
      addVol(e.station_id, kindName("super"), vs); addVol(e.station_id, kindName("gasoil"), vg);
      add(e.station_id, e.entry_date, vs * priceOf(e.station_id, e.entry_date, "super") + vg * priceOf(e.station_id, e.entry_date, "gasoil"), vs + vg);
    });

    const levels = d.levels.filter((l) => l.location_type === "station" && ids.has(l.station_id) && (productF === "all" || l.product_id === productF));
    const tickets = d.tickets.filter((t) => !t.station_id || ids.has(t.station_id));
    const supplies = d.supplies.filter((s) => ids.has(s.station_id));

    const byProd = (items: any[], qty: (x: any) => number) => {
      const m = new Map<string, number>();
      items.forEach((x) => { const k = pname(x.product_id); m.set(k, (m.get(k) ?? 0) + qty(x)); });
      return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    };
    const stockByProd = byProd(levels, (l) => Math.max(0, Number(l.theoretical) || 0));
    const suppliesShown = productF === "all" ? supplies : supplies.filter((s) => s.product_id === productF);
    const supplyByProd = byProd(suppliesShown, (s) => Number(s.qty_loaded ?? s.qty_approved ?? s.qty_requested) || 0);
    const supplyCountByProd = byProd(suppliesShown, () => 1);
    const salesByProd = [...volByProd.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const recons = (d.recons ?? []).filter((x) => ids.has(x.station_id) && x.workflow !== "validated");
    const hse = (d.hse ?? []).filter((x) => ids.has(x.station_id));
    const rows = stations.map((s) => {
      const lv = levels.filter((l) => l.station_id === s.id);
      const tk = tickets.filter((t) => t.station_id === s.id);
      const variance = lv.reduce((a, l) => a + Math.abs(Number(l.variance) || 0), 0);
      const varOut = lv.some((l) => l.variance != null && Math.abs(Number(l.variance)) > Math.max(1, Number(l.theoretical) || 0) * VAR_TOL);
      const reasons: string[] = [];
      let h: Health = "green";
      if (lv.some((l) => l.alert_level === "rupture" || l.alert_level === "critique")) { h = "red"; reasons.push("Stock critique/rupture"); }
      if (tk.some((t) => t.priority === "critical")) { h = "red"; reasons.push("Incident critique"); }
      if (hse.some((n) => n.station_id === s.id)) { h = "red"; reasons.push("Non-conformité HSE critique"); }
      const rs = recons.filter((x) => x.station_id === s.id);
      if (rs.some((x) => x.result === "critique")) { h = "red"; reasons.push("Réconciliation critique"); }
      if (h !== "red" && rs.some((x) => x.result === "anomalie" || x.result === "surveiller")) { h = "orange"; reasons.push("Écart de réconciliation"); }
      if (h !== "red") {
        if (lv.some((l) => l.alert_level === "faible")) { h = "orange"; reasons.push("Stock faible"); }
        if (varOut) { h = "orange"; reasons.push("Écart de stock"); }
        if (tk.length) { h = "orange"; reasons.push("Incident ouvert"); }
        if (lv.length === 0) { h = "orange"; reasons.push("Stock non initialisé"); }
      }
      const a = agg.get(s.id) ?? { amt: 0, vol: 0, amtDay: 0 };
      return { ...s, health: h, reasons, stock: lv.reduce((x, l) => x + Math.max(0, Number(l.theoretical) || 0), 0), variance, ...a };
    });

    const sum = (k: "amt" | "vol" | "amtDay" | "stock" | "variance") => rows.reduce((a, x) => a + (x[k] as number), 0);
    const ranked = [...rows].sort((a, b) => b.amt - a.amt);
    const trend = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date: date.slice(5).split("-").reverse().join("/"), amt: Math.round(v.amt), vol: Math.round(v.vol) }));
    return {
      trend, rows, ranked, levels, tickets, supplies, recons, hse, salesByProd, stockByProd, supplyByProd, supplyCountByProd, suppliesShown,
      kpi: {
        caDay: sum("amtDay"), caPeriod: sum("amt"), volume: sum("vol"), stock: sum("stock"), variance: sum("variance"),
        stations: rows.length, red: rows.filter((x) => x.health === "red").length, orange: rows.filter((x) => x.health === "orange").length,
        alerts: levels.filter((l) => l.alert_level && l.alert_level !== "normal").length,
      },
    };
  }, [d, productF, stationF, drill.zone, drill.station, salesDate, includePending, countries]);

  const countryName = (id?: string) => countries.find((c) => c.id === id)?.name ?? "—";
   const zoneName = (id?: string) => (id === "none" ? t("Sans zone") : d?.zones.find((z) => z.id === id)?.name ?? "—");
   const tenantName = tenants?.find?.((t: any) => t.id === tenantId)?.name ?? t("Groupe");

   if (!allowed.length) return <p className="text-muted-foreground">{t("Aucun pays autorisé pour ce compte.")}</p>;

  return (
    <div className="space-y-6">
      {pendingCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning">
          <span>{pendingCount} saisie(s) d'index en attente de validation N+1 {includePending ? "incluse(s) à titre provisoire" : "non comptée(s) dans les chiffres"}.</span>
          <Button size="sm" variant="outline" onClick={() => setIncludePending((v) => !v)}>
            {includePending ? "Saisies validées uniquement" : "Inclure les saisies pré-enregistrées"}
          </Button>
        </div>
      )}
      {/* Filtres */}
      <div className="flex flex-wrap items-center gap-2">
        <Select value={period} onValueChange={(v) => setPeriod(v as PeriodKey)}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
             <SelectItem value="day">{t("Veille (N-1)")}</SelectItem>
             <SelectItem value="today">{t("Aujourd'hui (J)")}</SelectItem><SelectItem value="7d">{t("7 derniers jours")}</SelectItem>
             <SelectItem value="30d">{t("30 derniers jours")}</SelectItem><SelectItem value="month">{t("Mois en cours")}</SelectItem>
          </SelectContent>
        </Select>
        {countries.length > 1 && (
          <Select value={countryF} onValueChange={(v) => { setCountryF(v); setDrill({}); setStationF("all"); }}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
               <SelectItem value="all">{t("Tous mes pays")}</SelectItem>
              {countries.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Select value={stationF} onValueChange={setStationF}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
             <SelectItem value="all">{t("Toutes les stations")}</SelectItem>
            {d?.stations.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={productF} onValueChange={setProductF}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
             <SelectItem value="all">{t("Tous les produits")}</SelectItem>
            {d?.products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}{countries.length > 1 ? "" : ""}</SelectItem>)}
          </SelectContent>
        </Select>
         <span className="text-xs text-muted-foreground">{r.start} → {r.end}</span>
         {q.isFetching && <span className="text-xs text-muted-foreground">{t("Actualisation…")}</span>}
      </div>

      <Tabs defaultValue="network">
      <TabsList>
        <TabsTrigger value="network">{t("Réseau")}</TabsTrigger>
        <TabsTrigger value="b2b">B2B</TabsTrigger>
      </TabsList>
      <TabsContent value="b2b">
        <CommandB2B tenantId={tenantId} scope={scope} start={r.start} end={r.end} stationF={stationF} />
      </TabsContent>
      <TabsContent value="network" className="space-y-6">

      {/* Fil d'Ariane drill-down */}
      <div className="flex flex-wrap items-center gap-1 text-sm">
        <Button variant="ghost" size="sm" onClick={() => setDrill({})}>{tenantName}</Button>
        {(drill.country || scope.length === 1) && <><ChevronRight className="h-4 w-4 text-muted-foreground" />
          <Button variant="ghost" size="sm" onClick={() => setDrill({ country: drill.country })}>{countryName(drill.country ?? scope[0])}</Button></>}
        {drill.zone && <><ChevronRight className="h-4 w-4 text-muted-foreground" />
          <Button variant="ghost" size="sm" onClick={() => setDrill({ country: drill.country, zone: drill.zone })}>{zoneName(drill.zone)}</Button></>}
        {drill.station && <><ChevronRight className="h-4 w-4 text-muted-foreground" />
          <span className="px-3 font-medium">{d?.stations.find((s) => s.id === drill.station)?.name}</span></>}
      </div>

      {q.isLoading || !view ? (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : q.error ? (
         <p className="text-destructive">{t("Impossible de charger les indicateurs.")}</p>
      ) : (
        <>
          {/* Bandeau synthèse réseau */}
          <div className="relative overflow-hidden rounded-xl border border-primary/20 bg-gradient-to-br from-primary/15 via-card to-card p-5">
            <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-primary/20 blur-3xl" />
            <div className="relative flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-xs uppercase tracking-widest text-muted-foreground">{t("Synthèse réseau")} · {tenantName}</div>
                <div className="mt-1 font-display text-3xl font-bold text-foreground">{fmt(view.kpi.caPeriod)} <span className="text-lg text-primary">FCFA</span></div>
                <div className="text-sm text-muted-foreground">{fmt(view.kpi.volume)} L {t("vendus")} · {fmt(view.kpi.stations)} {t("stations")}</div>
              </div>
              <div className="flex gap-2">
                {(["green", "orange", "red"] as Health[]).map((h) => (
                  <div key={h} className={`min-w-20 rounded-lg border px-3 py-2 text-center ${HEALTH_CLS[h]}`}>
                    <div className="font-display text-xl font-bold">{view.rows.filter((x) => x.health === h).length}</div>
                    <div className="text-[10px] uppercase tracking-wide">{t(HEALTH_LABEL[h])}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
             <Kpi big icon={Banknote} label={t(period === "today" ? "CA du jour (J)" : "CA veille (N-1)")} value={`${fmt(view.kpi.caDay)} F`} />
             <Kpi big icon={TrendingUp} label={t("CA de la période")} value={`${fmt(view.kpi.caPeriod)} F`} />
             <Kpi big icon={Fuel} label={t("Volume vendu")} value={`${fmt(view.kpi.volume)} L`} lines={view.salesByProd.map(([k, v]) => [k, `${fmt(v)} L`])} />
             <Kpi big icon={Package} label={t("Stock disponible")} value={`${fmt(view.kpi.stock)} L`} lines={view.stockByProd.map(([k, v]) => [k, `${fmt(v)} L`])} />
          </div>

          {view.trend.length > 1 && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">{t("Évolution des ventes")}</CardTitle></CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={view.trend} margin={{ left: 0, right: 8, top: 8 }}>
                    <defs><linearGradient id="ccAmt" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.5} /><stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} /></linearGradient></defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} width={56} tickFormatter={(v) => v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}k` : String(v)} />
                    <Tooltip contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} formatter={(v: number, n) => [n === "amt" ? `${fmt(v)} F` : `${fmt(v)} L`, n === "amt" ? t("CA") : t("Volume")]} />
                    <Area type="monotone" dataKey="amt" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#ccAmt)" />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
             <Kpi icon={MapPin} label={t("Stations")} value={fmt(view.kpi.stations)} />
             <Kpi icon={AlertTriangle} label={t("Critiques / surveillance")} value={`${view.kpi.red} / ${view.kpi.orange}`} tone={view.kpi.red ? "red" : view.kpi.orange ? "orange" : undefined} />
             <Kpi icon={Droplets} label={t("Écarts de stock (abs.)")} value={`${fmt(view.kpi.variance)} L`} />
             <Kpi icon={Truck} label={t("Appro. en cours")} value={fmt(view.suppliesShown.length)} lines={view.supplyByProd.map(([k, v], i) => [k, `${fmt(view.supplyCountByProd[i]?.[1] ?? 0)} · ${fmt(v)} L`])} />
             <Kpi icon={Activity} label={t("Alertes stock")} value={fmt(view.kpi.alerts)} tone={view.kpi.alerts ? "orange" : undefined} />
             <Kpi icon={Scale} label={t("Anomalies réconciliation")} value={`${view.recons.filter((x: any) => x.result === "critique").length} / ${view.recons.filter((x: any) => x.result === "anomalie").length}`} tone={view.recons.some((x: any) => x.result === "critique") ? "red" : view.recons.some((x: any) => x.result === "anomalie") ? "orange" : undefined} />
             <Kpi icon={LifeBuoy} label={t("Incidents ouverts")} value={fmt(view.tickets.length)} tone={view.tickets.some((t) => t.priority === "critical") ? "red" : undefined} />
          </div>

          {drill.station ? (
             <StationDetail station={view.rows[0]} data={d!} levels={view.levels} productF={productF} t={t} />
          ) : (
            <>
              {!drill.country && scope.length > 1 && (
                 <Card><CardHeader><CardTitle className="text-base">{t("Pays")}</CardTitle></CardHeader>
                  <CardContent className="grid gap-3 md:grid-cols-3">
                    {scope.map((cid) => {
                      const rs = view.rows.filter((x) => x.country_id === cid);
                      return <Group key={cid} title={countryName(cid)} rows={rs} onClick={() => setDrill({ country: cid })} />;
                    })}
                  </CardContent></Card>
              )}
              {(drill.country || scope.length === 1) && !drill.zone && d!.stations.some((s) => s.zone_id) && (
                 <Card><CardHeader><CardTitle className="text-base">{t("Zones")}</CardTitle></CardHeader>
                  <CardContent className="grid gap-3 md:grid-cols-3">
                    {[...new Set(view.rows.map((x) => x.zone_id ?? "none"))].map((z) => (
                      <Group key={z} title={zoneName(z)} rows={view.rows.filter((x) => (x.zone_id ?? "none") === z)} onClick={() => setDrill({ country: drill.country ?? scope[0], zone: z })} />
                    ))}
                  </CardContent></Card>
              )}

              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                   <CardTitle className="text-base">{t("Vue réseau")}</CardTitle>
                   <div className="flex gap-2 text-xs">{(["green", "orange", "red"] as Health[]).map((h) => <Badge key={h} variant="outline" className={HEALTH_CLS[h]}>{t(HEALTH_LABEL[h])}</Badge>)}</div>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[...view.rows].sort((a, b) => ({ red: 0, orange: 1, green: 2 }[a.health] - { red: 0, orange: 1, green: 2 }[b.health])).map((s) => (
                    <button key={s.id} onClick={() => setDrill({ country: s.country_id, zone: drill.zone, station: s.id })}
                      className={`rounded-lg border p-3 text-left transition hover:scale-[1.02] ${HEALTH_CLS[s.health as Health]}`}>
                       <div className="flex items-center justify-between"><span className="font-semibold text-foreground">{s.name}</span><span className="text-xs">{t(HEALTH_LABEL[s.health as Health])}</span></div>
                       <div className="mt-1 text-xs text-muted-foreground">{fmt(s.amt)} F · {fmt(s.vol)} L · {t("stock")} {fmt(s.stock)} L</div>
                       {s.reasons.length > 0 && <div className="mt-1 text-xs">{s.reasons.map(t).join(" · ")}</div>}
                    </button>
                  ))}
                   {view.rows.length === 0 && <p className="text-sm text-muted-foreground">{t("Aucune station dans ce périmètre.")}</p>}
                </CardContent>
              </Card>

              <div className="grid gap-4 md:grid-cols-2">
                 <Ranking title={t("Top stations")} icon={TrendingUp} rows={view.ranked.slice(0, 5)} empty={t("Aucune donnée.")} />
                 <Ranking title={t("Bottom stations")} icon={TrendingDown} rows={[...view.ranked].reverse().slice(0, 5)} empty={t("Aucune donnée.")} />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                 <Card><CardHeader><CardTitle className="text-base">{t("Approvisionnements en cours")}</CardTitle></CardHeader>
                  <CardContent className="space-y-1 text-sm">
                    {view.supplies.slice(0, 8).map((s) => <div key={s.id} className="flex justify-between"><span>{s.reference} · {d!.stations.find((x) => x.id === s.station_id)?.name}</span><Badge variant="outline">{s.status}</Badge></div>)}
                     {!view.supplies.length && <p className="text-muted-foreground">{t("Aucun.")}</p>}
                  </CardContent></Card>
                 <Card><CardHeader><CardTitle className="text-base">{t("Incidents ouverts")}</CardTitle></CardHeader>
                  <CardContent className="space-y-1 text-sm">
                    {view.tickets.slice(0, 8).map((t) => <div key={t.id} className="flex justify-between gap-2"><span className="truncate">{t.ticket_number} · {t.subject}</span><Badge variant="outline" className={t.priority === "critical" ? HEALTH_CLS.red : ""}>{t.priority}</Badge></div>)}
                     {!view.tickets.length && <p className="text-muted-foreground">{t("Aucun.")}</p>}
                  </CardContent></Card>
              </div>
              <Card className={view.hse.length ? "border-destructive/50" : ""}><CardHeader><CardTitle className="text-base flex items-center gap-2"><ShieldAlert className="h-4 w-4 text-destructive" />{t("Non-conformités HSE critiques")} ({view.hse.length})</CardTitle></CardHeader>
                <CardContent className="space-y-1 text-sm">
                  {view.hse.slice(0, 10).map((n) => <div key={n.id} className="flex justify-between gap-2"><span className="truncate">{d!.stations.find((x) => x.id === n.station_id)?.name} · {n.title}</span><Badge variant="outline" className={n.due_on && n.due_on < today ? HEALTH_CLS.red : ""}>{n.due_on ?? "—"}</Badge></div>)}
                  {!view.hse.length && <p className="text-muted-foreground">{t("Aucune.")}</p>}
                </CardContent></Card>
            </>
          )}
        </>
      )}
      </TabsContent>
      </Tabs>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, tone, big, lines }: { icon: any; label: string; value: string; tone?: Health; big?: boolean; lines?: [string, string][] }) {
  return (
    <Card className={`transition hover:border-primary/40 ${tone ? HEALTH_CLS[tone] : ""}`}>
      <CardContent className={big ? "p-5" : "p-3"}>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className={`flex items-center justify-center rounded-md bg-primary/10 text-primary ${big ? "h-8 w-8" : "h-6 w-6"}`}><Icon className={big ? "h-4 w-4" : "h-3.5 w-3.5"} /></span>{label}
        </div>
        <div className={`mt-2 font-display font-bold text-foreground ${big ? "text-2xl" : "text-lg"}`}>{value}</div>
        {!!lines?.length && (
          <div className="mt-2 space-y-0.5 border-t border-border/60 pt-2 text-xs">
            {lines.map(([k, v]) => <div key={k} className="flex justify-between gap-2"><span className="text-muted-foreground">{k}</span><span className="font-medium text-foreground">{v}</span></div>)}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Group({ title, rows, onClick }: { title: string; rows: any[]; onClick: () => void }) {
  const c = (h: Health) => rows.filter((r) => r.health === h).length;
  return (
    <button onClick={onClick} className="rounded-lg border border-border p-3 text-left hover:bg-muted/40">
      <div className="font-semibold">{title}</div>
      <div className="mt-1 text-xs text-muted-foreground">{rows.length} stations · {fmt(rows.reduce((a, r) => a + r.amt, 0))} F</div>
      <div className="mt-2 flex gap-1">{(["green", "orange", "red"] as Health[]).map((h) => <Badge key={h} variant="outline" className={HEALTH_CLS[h]}>{c(h)}</Badge>)}</div>
    </button>
  );
}

function Ranking({ title, icon: Icon, rows, empty }: { title: string; icon: any; rows: any[]; empty: string }) {
  return (
    <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Icon className="h-4 w-4" />{title}</CardTitle></CardHeader>
      <CardContent className="space-y-1 text-sm">
        {rows.map((s, i) => <div key={s.id} className="flex justify-between"><span>{i + 1}. {s.name}</span><span className="font-medium">{fmt(s.amt)} F · {fmt(s.vol)} L</span></div>)}
         {!rows.length && <p className="text-muted-foreground">{empty}</p>}
      </CardContent></Card>
  );
}

function StationDetail({ station, data, levels, productF, t }: { station: any; data: any; levels: any[]; productF: string; t: (text: string) => string }) {
  if (!station) return null;
  const tanks = data.tanks.filter((t: any) => t.station_id === station.id && (productF === "all" || t.product_id === productF));
  const pumps = data.pumps.filter((p: any) => p.station_id === station.id && (productF === "all" || p.product_id === productF));
  const prod = (id: string) => data.products.find((p: any) => p.id === id)?.name ?? "—";
  return (
    <div className="space-y-4">
      <Card className={HEALTH_CLS[station.health as Health]}>
        <CardContent className="p-4">
           <div className="font-display text-lg font-bold text-foreground">{station.name} — {t(HEALTH_LABEL[station.health as Health])}</div>
           <div className="text-sm text-muted-foreground">{station.location} · {station.reasons.length ? station.reasons.map(t).join(" · ") : t("Aucune anomalie")}</div>
        </CardContent>
      </Card>
       <Card><CardHeader><CardTitle className="text-base">{t("Cuves / produits")}</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          {tanks.map((tk: any) => {
            const l = levels.find((x) => x.tank_id === tk.id);
            const pct = l && tk.capacity_liters ? Math.min(100, (Number(l.theoretical) / tk.capacity_liters) * 100) : 0;
            const tone: Health = !l ? "orange" : l.alert_level === "rupture" || l.alert_level === "critique" ? "red" : l.alert_level === "faible" ? "orange" : "green";
            return (
              <div key={tk.id} className={`rounded-lg border p-3 ${HEALTH_CLS[tone]}`}>
                <div className="flex justify-between font-semibold text-foreground"><span>{tk.name}</span><span className="text-xs">{prod(tk.product_id)}</span></div>
                <div className="mt-2 h-2 rounded bg-muted"><div className="h-2 rounded bg-primary" style={{ width: `${pct}%` }} /></div>
                <div className="mt-1 text-xs text-muted-foreground">
                   {l ? `${fmt(Number(l.theoretical))} / ${fmt(tk.capacity_liters)} L · ${t("écart")} ${l.variance != null ? fmt(Number(l.variance)) + " L" : "—"}` : t("Stock non initialisé")}
                </div>
              </div>
            );
          })}
           {!tanks.length && <p className="text-sm text-muted-foreground">{t("Aucune cuve.")}</p>}
        </CardContent></Card>
       <Card><CardHeader><CardTitle className="text-base">{t("Pompes")}</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {pumps.map((p: any) => <Badge key={p.id} variant="outline" className={p.status === "active" ? HEALTH_CLS.green : HEALTH_CLS.orange}>{p.name} · {prod(p.product_id)} · {data.tanks.find((t: any) => t.id === p.tank_id)?.name ?? "—"}</Badge>)}
           {!pumps.length && <p className="text-sm text-muted-foreground">{t("Aucune pompe.")}</p>}
        </CardContent></Card>
    </div>
  );
}
