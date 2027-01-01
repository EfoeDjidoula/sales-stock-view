import { Building2 } from "lucide-react";
import { useTenant } from "@/hooks/useTenant";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUserRoles } from "@/hooks/useUserRoles";
import { useLanguage } from "@/hooks/useLanguage";
import { toast } from "sonner";

export const TenantSelector = () => {
  const { tenants, tenantId, setTenantId, canSwitchTenant, workspaces, switchWorkspace } = useTenant();
  const { isAdmin } = useUserRoles();
  const { t } = useLanguage();

  // Compte rattaché à plusieurs sociétés : la bascule change les droits côté serveur.
  if (tenantId && !canSwitchTenant && workspaces.length > 1) {
    return (
      <Select
        value={tenantId}
        onValueChange={(id) => {
          if (id === tenantId) return;
          switchWorkspace(id).catch((e: { message?: string }) =>
            toast.error(e?.message || "Changement de société impossible"),
          );
        }}
      >
        <SelectTrigger data-testid="workspace-switcher" aria-label={t("Société")} className="w-[220px] bg-card border-border hover:border-primary/50 transition-colors">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-primary" />
            <SelectValue placeholder={t("Société")} />
          </div>
        </SelectTrigger>
        <SelectContent className="bg-card border-border">
          {workspaces.map((w) => (
            <SelectItem key={w.tenant_id} value={w.tenant_id}>
              <div className="flex items-center gap-2">
                <span className="font-medium">{w.trade_name || w.name}</span>
                <span className="text-xs text-muted-foreground">({w.code})</span>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (!isAdmin || !canSwitchTenant || !tenantId) return null;

  return (
    <Select value={tenantId} onValueChange={setTenantId}>
      <SelectTrigger className="w-[220px] bg-card border-border hover:border-primary/50 transition-colors">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-primary" />
           <SelectValue placeholder={t("Client")} />
        </div>
      </SelectTrigger>
      <SelectContent className="bg-card border-border">
        {tenants.map((t) => (
          <SelectItem key={t.id} value={t.id}>
            <div className="flex items-center gap-2">
              <span className="font-medium">{t.trade_name || t.name}</span>
              <span className="text-xs text-muted-foreground">({t.code})</span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
