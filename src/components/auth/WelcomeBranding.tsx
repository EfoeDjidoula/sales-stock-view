import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { currentHostSlug, loginLogo, resolveLoginWorkspace } from "@/lib/loginBranding";
import officialLogo from "@/assets/lumatek-symbol.asset.json";
import wordmarkLight from "@/assets/lumatek-wordmark-light.asset.json";
import wordmarkDark from "@/assets/lumatek-wordmark-dark.asset.json";

export function ClientLogo({ workspace }: { workspace: string | null }) {
  const slug = currentHostSlug();
  const tenantId = slug ?? resolveLoginWorkspace(workspace);
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const { data: brand, isPending, isError } = useQuery({
    queryKey: ["login-branding", tenantId],
    queryFn: async ({ signal }) => {
      if (!tenantId) return null;
      const { data, error } = slug
        ? await supabase.rpc("login_branding_by_slug", { _slug: slug }).abortSignal(signal)
        : await supabase.rpc("login_branding", { _tenant_id: tenantId }).abortSignal(signal);
      if (error) throw error;
      return data?.[0] ?? null;
    },
    enabled: !!tenantId,
    staleTime: 30_000,
    retry: 1,
    meta: { persist: false },
  });
  const loading = !!tenantId && isPending;
  const logo = tenantId && (!brand || isError) ? null : loginLogo(brand ?? null, officialLogo.url);
  const name = brand?.name || (tenantId ? null : "LUMATEK TECHNOLOGY");

  return (
      <div className="flex h-24 w-full max-w-56 items-center justify-center" aria-busy={loading}>
        {loading ? (
          <div className="h-20 w-20 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
        ) : logo && failedLogo !== logo ? (
          <img src={logo} alt={name || "Logo de l’espace"} className="max-h-full max-w-full object-contain" onError={() => setFailedLogo(logo)} />
        ) : (
          <div className="flex flex-col items-center gap-3 text-muted-foreground">
            <Building2 className="h-14 w-14" aria-hidden="true" />
            {name && <span className="text-base font-semibold">{name}</span>}
          </div>
        )}
      </div>
  );
}

export function WelcomeBranding() {
  return (
    <>
      <div className="flex h-36 w-full max-w-64 items-center justify-center sm:h-40">
        <img src={officialLogo.url} alt="LUMATEK TECHNOLOGY" className="max-h-full max-w-full object-contain" />
      </div>
      <h1 className="w-full max-w-2xl">
        <span className="sr-only">LUMATEK TECHNOLOGY</span>
        <img src={wordmarkLight.url} alt="" aria-hidden="true" className="block aspect-[141/25] w-full object-contain dark:hidden" />
        <img src={wordmarkDark.url} alt="" aria-hidden="true" className="hidden aspect-[141/25] w-full object-contain dark:block" />
      </h1>
    </>
  );
}