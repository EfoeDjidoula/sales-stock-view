import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Dataset } from "./index";

/** Charge le jeu de données BI, toujours borné au tenant actif et aux pays autorisés (RLS en plus côté serveur). */
export const useBiDataset = (tenantId: string | null | undefined, countryIds: string[], start: string, end: string, strict = false) =>
  useQuery({
    queryKey: ["bi-dataset", tenantId, countryIds, start, end, strict],
    enabled: !!tenantId && countryIds.length > 0,
    queryFn: async (): Promise<Dataset & { zones: any[]; clients: any[]; countries: string[] }> => {
      const sb = supabase as any;
      const q = (t: string, cols: string) => sb.from(t).select(cols).eq("tenant_id", tenantId).in("country_id", countryIds);
      // Lecture paginée : sans cela l'API tronque à 1 000 lignes et la période s'arrête silencieusement.
      const page = async (mk: () => any) => {
        const rows: any[] = [];
        for (let a = 0; ; a += 1000) {
          const r = await mk().order("id").range(a, a + 999);
          if (r.error) return { data: null, error: r.error };
          rows.push(...(r.data ?? []));
          if ((r.data ?? []).length < 1000) return { data: rows, error: null };
        }
      };
      const res = await Promise.all([
        page(() => q("stations", "id,name,country_id,zone_id,status")),
        page(() => q("petroleum_products", "id,name,code")),
        page(() => q("daily_closures", "id,station_id,closure_date,status").gte("closure_date", start).lte("closure_date", end)),
        page(() => q("closure_sales", "closure_id,product_id,volume,amount")),
        page(() => q("closure_payments", "closure_id,payment_method_id,amount")),
        page(() => q("payment_methods", "id,code,kind")),
        page(() => q("index_entries", "station_id,entry_date,total_super_liters,total_gasoil_liters").eq("status", "valide").gte("entry_date", start).lte("entry_date", end)),
        q("stock_levels", "station_id,tank_id,product_id,theoretical,capacity,variance,alert_level"),
        page(() => q("reconciliations", "station_id,recon_date,result,volume_variance,value_variance").gte("recon_date", start).lte("recon_date", end)),
        page(() => q("b2b_consumptions", "client_id,station_id,product_id,consumed_on,litres,amount").gte("consumed_on", start).lte("consumed_on", end)),
        page(() => q("b2b_invoices", "id,client_id,amount,due_on")),
        page(() => q("b2b_payments", "invoice_id,amount")),
        page(() => q("price_structures", "country_id,effective_date,is_active,elements,super_price,gasoil_price")),
        page(() => q("maintenance_assets", "id,station_id,status")),
        page(() => q("maintenance_work_orders", "asset_id,downtime_hours,labour_cost,parts_cost,completed_at,opened_at")),
        page(() => q("hse_inspections", "station_id,inspected_on,status,score")),
        page(() => q("hse_nonconformities", "station_id").eq("severity", "critical").neq("status", "closed")),
        page(() => q("perequation_zones", "id,name")),
        page(() => q("clients", "id,name,country_id")),
        // codes ISO des pays du périmètre : seuls Bénin a un repli de prix historique
        sb.from("countries").select("id,iso_code").in("id", countryIds),
      ]);
      const [st] = res;
      if (st.error) throw st.error;
      if (strict) {
        // Forecasts must not interpret a failed sales/stock query as zero activity.
        for (const i of [1, 2, 3, 6, 7]) if (res[i].error) throw res[i].error;
      }
      const v = (i: number) => (res[i].error ? [] : res[i].data ?? []);
      return {
        stations: v(0), products: v(1), closures: v(2), closureSales: v(3), closurePayments: v(4), paymentMethods: v(5),
        entries: v(6), levels: v(7), recons: v(8), consumptions: v(9), invoices: v(10), payments: v(11), priceStructures: v(12),
        assets: v(13), workOrders: v(14), inspections: v(15), criticalNc: v(16), zones: v(17), clients: v(18), countries: countryIds,
        countryIso: Object.fromEntries(((res[19] as any).error ? [] : (res[19] as any).data ?? []).map((c: any) => [c.id, c.iso_code])),
      };
    },
  });
