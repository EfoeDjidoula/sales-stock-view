import { createContext, useContext, useEffect, useMemo, useState, ReactNode, type Context } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { currentHostSlug, rememberLoginWorkspace } from "@/lib/loginBranding";

export interface Tenant {
  id: string;
  code: string;
  slug: string;
  name: string;
  legal_name: string | null;
  trade_name: string;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  primary_color: string;
  secondary_color: string;
  default_currency: string;
  default_language: string;
  status: string;
  favicon_url?: string | null;
  app_title?: string | null;
  app_description?: string | null;
  tax_id?: string | null;
  bank_details?: string | null;
  footer_note?: string | null;
  show_powered_by?: boolean;
  powered_by_label?: string | null;
}

export interface Workspace {
  tenant_id: string;
  name: string;
  trade_name: string | null;
  code: string;
  is_home: boolean;
  is_current: boolean;
}

const STORAGE_KEY = "lumatek.selectedTenantId";

interface TenantContextType {
  tenantId: string | null;
  tenant: Tenant | null;
  tenants: Tenant[];
  homeTenantId: string | null;
  isLoading: boolean;
  canSwitchTenant: boolean;
  /** Sociétés rattachées au compte (vide pour un compte mono-société). */
  workspaces: Workspace[];
  /** Bascule serveur vers une autre société rattachée, puis recharge l'application. */
  switchWorkspace: (id: string) => Promise<void>;
  setTenantId: (id: string) => void;
  refetchTenants: () => void;
}

// Kept on globalThis so a hot reload reuses the context of the mounted provider.
const tenantContextStore = globalThis as typeof globalThis & { __lumatekTenantContext?: Context<TenantContextType | undefined> };
const TenantContext = (tenantContextStore.__lumatekTenantContext ??= createContext<TenantContextType | undefined>(undefined));

export const TenantProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTenant = searchParams.get("tenant");
  const [override, setOverride] = useState<string | null>(
    () =>
      urlTenant ??
      (typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null)
  );

  // Un lien partagé (?tenant=) prend le pas sur la sélection locale
  useEffect(() => {
    if (urlTenant && urlTenant !== override) setOverride(urlTenant);
  }, [urlTenant]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tenant rattaché au profil de l'utilisateur connecté
  const profileQuery = useQuery({
    queryKey: ["profile-tenant", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("tenant_id")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return (data?.tenant_id as string) ?? null;
    },
    enabled: !!user?.id,
  });

  // Tenants visibles (RLS : son propre tenant, tous pour les admins)
  const tenantsQuery = useQuery({
    queryKey: ["tenants"],
    queryFn: async () => {
      const { data, error } = await supabase.from("tenants").select("*").order("name");
      if (error) throw error;
      return (data || []) as Tenant[];
    },
    enabled: !!user?.id,
  });

  // Sociétés rattachées au compte : les droits ne sont actifs que dans une seule à la fois (bascule côté serveur).
  const workspacesQuery = useQuery({
    queryKey: ["my-workspaces", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_workspaces");
      if (error) throw error;
      return (data || []) as Workspace[];
    },
    enabled: !!user?.id,
  });

  const switchWorkspace = async (id: string) => {
    const { error } = await supabase.rpc("workspace_switch", { _tenant: id });
    if (error) throw error;
    window.localStorage.setItem(STORAGE_KEY, id);
    // Rechargement complet : aucune donnée de la société précédente ne reste en mémoire.
    window.location.assign(`${window.location.pathname}?tenant=${id}`);
  };

  const homeTenantId = profileQuery.data ?? null;
  const tenants = useMemo(() => tenantsQuery.data ?? [], [tenantsQuery.data]);

  const hostSlug = currentHostSlug();
  const tenantId = useMemo(() => {
    // A workspace subdomain selects among tenants the user can already see (RLS), never grants one.
    const hostTenant = hostSlug ? tenants.find((t) => t.slug?.toLowerCase() === hostSlug) : null;
    if (hostTenant) return hostTenant.id;
    if (override && tenants.some((t) => t.id === override)) return override;
    return homeTenantId;
  }, [hostSlug, override, tenants, homeTenantId]);

  const tenant = useMemo(
    () => tenants.find((t) => t.id === tenantId) ?? null,
    [tenants, tenantId]
  );

  useEffect(() => {
    // Remember only an authenticated, resolved workspace, not an arbitrary login link.
    if (user && tenant && user.app_metadata?.provider !== "demo") {
      rememberLoginWorkspace(tenant.id);
    }
  }, [user, tenant]);

  const setTenantId = (id: string) => {
    setOverride(id);
    window.localStorage.setItem(STORAGE_KEY, id);
  };

  // Synchronise l'URL avec le tenant actif (refresh / partage de lien)
  useEffect(() => {
    if (!tenantId || hostSlug) return;
    if (searchParams.get("tenant") === tenantId) return;
    const next = new URLSearchParams(searchParams);
    next.set("tenant", tenantId);
    setSearchParams(next, { replace: true });
  }, [tenantId, hostSlug, searchParams, setSearchParams]);

  // Toute bascule de tenant recharge l'ensemble des données affichées
  useEffect(() => {
    if (!tenantId) return;
    queryClient.invalidateQueries();
  }, [tenantId, queryClient]);

  const value: TenantContextType = {
    tenantId,
    tenant,
    tenants,
    homeTenantId,
    isLoading: profileQuery.isLoading || tenantsQuery.isLoading,
    canSwitchTenant: tenants.length > 1,
    workspaces: workspacesQuery.data ?? [],
    switchWorkspace,
    setTenantId,
    refetchTenants: () => {
      tenantsQuery.refetch();
    },
  };

  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
};

export const useTenant = () => {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant must be used within a TenantProvider");
  return ctx;
};
