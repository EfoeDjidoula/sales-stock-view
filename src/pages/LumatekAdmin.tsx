import { PageMeta } from "@/components/seo/PageMeta";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { usePlatformAdmin } from "@/hooks/usePlatformAdmin";
import { AccessDenied } from "@/components/AccessDenied";
import { ProfileMenu } from "@/components/ProfileMenu";
import { useLanguage } from "@/hooks/useLanguage";
import { LumatekDashboard } from "@/components/lumatek/LumatekDashboard";
import { LumatekClients } from "@/components/lumatek/LumatekClients";
import { LumatekUsers } from "@/components/lumatek/LumatekUsers";
import { LumatekCountries } from "@/components/lumatek/LumatekCountries";
import { LumatekModules } from "@/components/lumatek/LumatekModules";
import { LumatekContracts } from "@/components/lumatek/LumatekContracts";
import { LumatekLicenses } from "@/components/lumatek/LumatekLicenses";
import { LumatekInvoices } from "@/components/lumatek/LumatekInvoices";
import { SupportTickets } from "@/components/support/SupportTickets";
import { LumatekAuditLog } from "@/components/lumatek/LumatekAuditLog";
import { LumatekApiHub } from "@/components/lumatek/LumatekApiHub";
import { LumatekIntegrations } from "@/components/lumatek/LumatekIntegrations";
import { LumatekSettings } from "@/components/lumatek/LumatekSettings";
import {
  LayoutDashboard,
  Building2,
  Users,
  Globe2,
  Blocks,
  KeyRound,
  FileSignature,
  Receipt,
  LifeBuoy,
  ScrollText,
  Settings,
  ArrowLeft,
  ShieldAlert,
  Webhook,
  Plug,
} from "lucide-react";

const MENU = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "clients", label: "Clients", icon: Building2 },
  { id: "utilisateurs", label: "Utilisateurs", icon: Users },
  { id: "pays", label: "Pays", icon: Globe2 },
  { id: "modules", label: "Modules", icon: Blocks },
  { id: "licences", label: "Licences", icon: KeyRound },
  { id: "contrats", label: "Contrats & Maintenance", icon: FileSignature },
  { id: "factures", label: "Factures clients", icon: Receipt },
  { id: "support", label: "Support · Tickets clients", icon: LifeBuoy },
  { id: "api", label: "API Hub & Webhooks", icon: Webhook },
  { id: "integrations", label: "Intégrations Enterprise", icon: Plug },
  { id: "journal", label: "Journal système", icon: ScrollText },
  { id: "parametres", label: "Paramètres", icon: Settings },
] as const;

type MenuId = (typeof MENU)[number]["id"];

const LumatekAdmin = () => {
  const { isPlatformAdmin, isLoading } = usePlatformAdmin();
  const [active, setActive] = useState<MenuId>("dashboard");
  const { t } = useLanguage();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background p-8">
        <Skeleton className="h-10 w-64" />
      </div>
    );
  }

  if (!isPlatformAdmin) {
    return (
      <div className="min-h-screen bg-background p-8">
        <AccessDenied />
      </div>
    );
  }

  const renderContent = () => {
    switch (active) {
      case "dashboard":
        return <LumatekDashboard />;
      case "clients":
        return <LumatekClients />;
      case "utilisateurs":
        return <LumatekUsers />;
      case "pays":
        return <LumatekCountries />;
      case "modules":
        return <LumatekModules />;
      case "licences":
        return <LumatekLicenses />;
      case "contrats":
        return <LumatekContracts />;
      case "factures":
        return <LumatekInvoices />;
      case "support":
        return <SupportTickets mode="lumatek" />;
      case "api":
        return <LumatekApiHub />;
      case "integrations":
        return <LumatekIntegrations />;
      case "journal":
        return <LumatekAuditLog />;
      case "parametres":
        return <LumatekSettings />;
    }
  };

   const activeLabel = t(MENU.find((m) => m.id === active)?.label ?? "");

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <PageMeta title="Administration LUMATEK" path="/lumatek" noindex description="Espace d'administration de la plateforme : clients, licences, contrats, pays et intégrations." />
      {/* Bandeau distinctif espace LUMATEK */}
      <header className="border-b border-indigo-500/30 bg-gradient-to-r from-indigo-950 via-slate-950 to-slate-950">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-indigo-500/20 p-2">
              <ShieldAlert className="h-5 w-5 text-indigo-300" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">LUMATEK SaaS Administration</h1>
               <p className="text-xs text-slate-400">{t("Espace Super Admin — accès transversal à tous les clients")}</p>
            </div>
            <Badge variant="outline" className="border-indigo-400/40 text-indigo-300">
              SUPER ADMIN
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="gap-2 border-indigo-500/40">
              <Link to="/">
                 <ArrowLeft className="h-4 w-4" /> {t("Espace client")}
              </Link>
            </Button>
            <ProfileMenu />
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1600px] flex-col gap-6 px-4 py-6 lg:flex-row">
        <nav className="lg:w-64 shrink-0">
          <ul className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible">
            {MENU.map((item) => (
              <li key={item.id}>
                <button
                  onClick={() => setActive(item.id)}
                  className={cn(
                    "flex w-full items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm transition-colors",
                    active === item.id
                      ? "bg-indigo-500/20 text-indigo-200 border border-indigo-500/40"
                      : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 border border-transparent"
                  )}
                >
                  <item.icon className="h-4 w-4" />
                   {t(item.label)}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <main className="min-w-0 flex-1 space-y-4">
          <h2 className="text-xl font-semibold">{activeLabel}</h2>
          {renderContent()}
        </main>
      </div>
    </div>
  );
};

export default LumatekAdmin;
