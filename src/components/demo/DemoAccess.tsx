import { BarChart3, Fuel, Truck, FlaskConical, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useLanguage } from "@/hooks/useLanguage";
import { startDemo } from "@/lib/demo/demoMode";
import type { DemoRole } from "@/lib/demo/demoData";

const PROFILES: { role: DemoRole; title: string; text: string; Icon: typeof Fuel }[] = [
  { role: "admin", title: "Directeur Général / Contrôleur", text: "Accès complet : Command Center, ventes, stocks, BI, B2B, réconciliation.", Icon: BarChart3 },
  { role: "operator", title: "Gérant de Station", text: "Saisie des index, jauges des cuves et clôture journalière.", Icon: Fuel },
  { role: "manager", title: "Superviseur Logistique & B2B", text: "Commandes, dépotages, stocks et facturation B2B.", Icon: Truck },
];

/** Accès démo en 1 clic, sans identifiant ni accès à la base réelle. */
export const DemoAccess = () => {
  const { t } = useLanguage();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" className="h-10 shrink-0 gap-2 px-3 text-xs">
          <FlaskConical className="h-4 w-4 text-primary" aria-hidden="true" />
          {t("Mode démo")}
          <ChevronDown className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-2rem)]">
        {PROFILES.map(({ role, title, Icon }) => (
          <DropdownMenuItem key={role} className="gap-2 py-3" onSelect={() => void startDemo(role)}>
            <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 whitespace-normal">{t(title)}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
