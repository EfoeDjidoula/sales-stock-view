import { useEffect, useMemo } from "react";
import { Helmet } from "react-helmet-async";
import { useTenant } from "@/hooks/useTenant";
import { useOptionalCountry } from "@/hooks/useCountry";
import {
  BrandIdentity,
  DEFAULT_BRAND,
  applyCountryIdentity,
  setActiveBrand,
} from "@/lib/branding";
import { preloadLetterheadLogo } from "@/lib/pdfLetterhead";

const applyColor = (variable: string, value: string | null | undefined) => {
  const root = document.documentElement;
  if (value && /^\d+(\.\d+)?\s+\d+(\.\d+)?%\s+\d+(\.\d+)?%$/.test(value.trim())) {
    root.style.setProperty(variable, value.trim());
  } else {
    root.style.removeProperty(variable);
  }
};

const applyFavicon = (url: string | null) => {
  if (!url) return;
  let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    document.head.appendChild(link);
  }
  link.href = url;
};

/**
 * Identité visuelle de la société active (white label).
 * Chaque société ne voit que sa propre configuration.
 */
export const useBranding = (): BrandIdentity => {
  const { tenant } = useTenant();
  // L'identité légale du pays actif remplace celle de la société quand elle est renseignée
  const country = useOptionalCountry()?.country ?? null;

  return useMemo<BrandIdentity>(() => {
    if (!tenant) return DEFAULT_BRAND;
    return applyCountryIdentity({
      tenantId: tenant.id,
      companyName: tenant.trade_name || tenant.name,
      legalName: tenant.legal_name || tenant.name,
      logoUrl: tenant.logo_url || null,
      faviconUrl: tenant.favicon_url || null,
      primaryColor: tenant.primary_color || DEFAULT_BRAND.primaryColor,
      secondaryColor: tenant.secondary_color || DEFAULT_BRAND.secondaryColor,
      address: tenant.address || null,
      phone: tenant.phone || null,
      email: tenant.email || null,
      website: tenant.website || null,
      taxId: tenant.tax_id || null,
      bankDetails: tenant.bank_details || null,
      currency: tenant.default_currency || DEFAULT_BRAND.currency,
      language: tenant.default_language || DEFAULT_BRAND.language,
      appTitle: tenant.app_title || null,
      appDescription: tenant.app_description || null,
      footerNote: tenant.footer_note || null,
      poweredBy:
        tenant.show_powered_by === false
          ? null
          : tenant.powered_by_label || DEFAULT_BRAND.poweredBy,
    }, country);
  }, [tenant, country]);
};

/** Applique dynamiquement thème, titre et favicon de la société active */
export const BrandingProvider = ({ children }: { children: React.ReactNode }) => {
  const brand = useBranding();

  useEffect(() => {
    setActiveBrand(brand);
    void preloadLetterheadLogo(brand.logoUrl);
    // Sans couleur propre à la société, la palette CSS (claire/sombre) s'applique.
    const ownPrimary = brand.primaryColor !== DEFAULT_BRAND.primaryColor ? brand.primaryColor : null;
    const ownAccent = brand.secondaryColor !== DEFAULT_BRAND.secondaryColor ? brand.secondaryColor : null;
    applyColor("--primary", ownPrimary);
    applyColor("--ring", ownPrimary);
    applyColor("--sidebar-primary", ownPrimary);
    applyColor("--sidebar-ring", ownPrimary);
    applyColor("--chart-1", ownPrimary);
    applyColor("--accent", ownAccent);
    applyColor("--chart-4", ownAccent);
    applyFavicon(brand.faviconUrl);
  }, [brand]);

  // Default title; each page overrides it through PageMeta.
  return (
    <>
      <Helmet>
        <title>{brand.appTitle || `${brand.companyName} — Gestion des stations`}</title>
        {brand.appDescription ? <meta name="description" content={brand.appDescription} /> : null}
      </Helmet>
      {children}
    </>
  );
};
