import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/hooks/useTenant";
import { usePlatformAdmin } from "@/hooks/usePlatformAdmin";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Building2, Loader2, Pencil, Plus, Unlink } from "lucide-react";
import { toast } from "sonner";

interface UserWorkspace {
  tenant_id: string;
  tenant_name: string;
  is_home: boolean;
  is_current: boolean;
  role_id: string | null;
  role_name: string | null;
  country_ids: string[];
  country_names: string[];
  station_ids: string[];
}

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((v) => v !== id) : [...list, id]);

/** Sociétés supplémentaires d'un compte. Réservé au super administrateur (contrôlé aussi côté serveur). */
export const UserWorkspacesSection = ({ userId, enabled }: { userId: string; enabled: boolean }) => {
  const { isPlatformAdmin } = usePlatformAdmin();
  const { tenants } = useTenant();
  const queryClient = useQueryClient();
  const [tenantId, setTenantId] = useState("");
  const [roleId, setRoleId] = useState("");
  const [countryIds, setCountryIds] = useState<string[]>([]);
  const [stationIds, setStationIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirmDetach, setConfirmDetach] = useState<string | null>(null);
  const active = enabled && isPlatformAdmin;

  const workspacesQuery = useQuery({
    queryKey: ["user-workspaces", userId],
    enabled: active,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("user_workspaces", { _user: userId });
      if (error) throw error;
      return (data || []) as UserWorkspace[];
    },
  });
  const profileQuery = useQuery({
    queryKey: ["user-workspace-profile", userId],
    enabled: active,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("tenant_id").eq("user_id", userId).maybeSingle();
      if (error) throw error;
      return (data?.tenant_id as string | null) ?? null;
    },
  });
  const optionsQuery = useQuery({
    queryKey: ["workspace-attach-options", tenantId],
    enabled: active && !!tenantId,
    queryFn: async () => {
      const [roles, countries, stations] = await Promise.all([
        supabase.from("roles").select("id, name, tenant_id").or(`tenant_id.is.null,tenant_id.eq.${tenantId}`).order("position").order("name"),
        supabase.from("tenant_countries").select("country_id, countries ( name, flag )").eq("tenant_id", tenantId).eq("is_active", true),
        supabase.from("stations").select("id, name, country_id").eq("tenant_id", tenantId).order("name").limit(1000),
      ]);
      const error = roles.error || countries.error || stations.error;
      if (error) throw error;
      return {
        roles: roles.data || [],
        countries: (countries.data || []).map((r) => ({
          id: r.country_id as string,
          name: (r.countries as { name?: string } | null)?.name ?? "Pays",
          flag: (r.countries as { flag?: string | null } | null)?.flag ?? "",
        })),
        stations: stations.data || [],
      };
    },
  });

  if (!isPlatformAdmin) return null;

  const workspaces = workspacesQuery.data || [];
  const attachedIds = new Set(workspaces.map((w) => w.tenant_id));
  const secondary = workspaces.filter((w) => !w.is_home);
  const editing = attachedIds.has(tenantId);
  const candidates = tenants.filter((t) => t.status === "active" && t.id !== profileQuery.data && (!attachedIds.has(t.id) || t.id === tenantId));
  const stations = (optionsQuery.data?.stations || []).filter((s) => countryIds.includes(s.country_id as string));

  const reset = () => { setTenantId(""); setRoleId(""); setCountryIds([]); setStationIds([]); };
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["user-workspaces", userId] });

  const startEdit = (w: UserWorkspace) => {
    setTenantId(w.tenant_id); setRoleId(w.role_id ?? ""); setCountryIds(w.country_ids); setStationIds(w.station_ids);
  };

  const save = async () => {
    if (!tenantId) return toast.error("Choisissez une société");
    if (!roleId) return toast.error("Choisissez un rôle pour cette société");
    if (!countryIds.length) return toast.error("Choisissez au moins un pays autorisé");
    setBusy(true);
    const { error } = await supabase.rpc("workspace_attach_user", {
      _user: userId, _tenant: tenantId, _role: roleId, _countries: countryIds,
      _stations: stationIds.filter((id) => stations.some((s) => s.id === id)),
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(editing ? "Accès à la société mis à jour" : "Société rattachée au compte");
    reset();
    refresh();
  };

  const detach = async (id: string) => {
    setBusy(true);
    const { error } = await supabase.rpc("workspace_detach_user", { _user: userId, _tenant: id });
    setBusy(false);
    setConfirmDetach(null);
    if (error) return toast.error(error.message);
    toast.success("Société détachée du compte");
    if (tenantId === id) reset();
    refresh();
  };

  return (
    <div className="space-y-3 rounded-md border p-3" data-testid="user-workspaces">
      <div>
        <Label className="flex items-center gap-2"><Building2 className="w-4 h-4 text-primary" />Autres sociétés rattachées</Label>
        <p className="text-xs text-muted-foreground mt-1">
          Le compte garde un rôle et des pays distincts dans chaque société. La personne choisit la société de travail depuis le sélecteur en haut de l'écran ; ses droits ne se mélangent jamais.
        </p>
      </div>

      {secondary.length === 0 && <p className="text-sm text-muted-foreground">Aucune autre société rattachée.</p>}
      {secondary.map((w) => (
        <div key={w.tenant_id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2">
          <div className="min-w-0">
            <p className="text-sm font-medium flex items-center gap-2">
              {w.tenant_name}
              {w.is_current && <Badge variant="secondary">Société en cours</Badge>}
            </p>
            <p className="text-xs text-muted-foreground">
              {w.role_name ?? "Rôle à définir"} · {w.country_names.join(", ") || "Aucun pays"}
              {w.station_ids.length > 0 && ` · ${w.station_ids.length} station(s)`}
            </p>
          </div>
          <div className="flex gap-2">
            {confirmDetach === w.tenant_id ? (
              <>
                <Button size="sm" variant="destructive" disabled={busy} onClick={() => detach(w.tenant_id)}>Confirmer le détachement</Button>
                <Button size="sm" variant="outline" onClick={() => setConfirmDetach(null)}>Annuler</Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="outline" className="gap-1" onClick={() => startEdit(w)}><Pencil className="w-3.5 h-3.5" />Modifier</Button>
                <Button size="sm" variant="outline" className="gap-1" onClick={() => setConfirmDetach(w.tenant_id)}><Unlink className="w-3.5 h-3.5" />Détacher</Button>
              </>
            )}
          </div>
        </div>
      ))}

      <div className="space-y-3 border-t pt-3">
        <div className="space-y-2">
          <Label>{editing ? "Société à modifier" : "Rattacher à une autre société"}</Label>
          <Select value={tenantId} onValueChange={(id) => { setTenantId(id); setRoleId(""); setCountryIds([]); setStationIds([]); }}>
            <SelectTrigger aria-label="Société à rattacher"><SelectValue placeholder="Choisir une société" /></SelectTrigger>
            <SelectContent>
              {candidates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {tenantId && optionsQuery.isLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
        {tenantId && optionsQuery.isError && <p className="text-sm text-destructive">Impossible de charger les rôles et pays de cette société.</p>}
        {tenantId && optionsQuery.data && (
          <>
            <div className="space-y-2">
              <Label>Rôle dans cette société</Label>
              <Select value={roleId} onValueChange={setRoleId}>
                <SelectTrigger aria-label="Rôle dans cette société"><SelectValue placeholder="Choisir un rôle" /></SelectTrigger>
                <SelectContent>
                  {optionsQuery.data.roles.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Pays autorisés dans cette société</Label>
              <div className="grid grid-cols-2 gap-2">
                {optionsQuery.data.countries.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 rounded-md border px-3 py-2 cursor-pointer">
                    <Checkbox checked={countryIds.includes(c.id)} onCheckedChange={() => setCountryIds((prev) => toggle(prev, c.id))} />
                    <span className="text-sm">{c.flag} {c.name}</span>
                  </label>
                ))}
                {!optionsQuery.data.countries.length && <p className="text-sm text-muted-foreground">Aucun pays actif pour cette société.</p>}
              </div>
            </div>
            {stations.length > 0 && (
              <div className="space-y-2">
                <Label>Stations autorisées (facultatif)</Label>
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                  {stations.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 rounded-md border px-3 py-2 cursor-pointer">
                      <Checkbox checked={stationIds.includes(s.id)} onCheckedChange={() => setStationIds((prev) => toggle(prev, s.id))} />
                      <span className="text-sm">{s.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={reset}>Annuler</Button>
              <Button size="sm" className="gap-1" disabled={busy} onClick={save}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                {editing ? "Enregistrer cet accès" : "Rattacher la société"}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
