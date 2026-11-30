export interface LoginBrand {
  name: string;
  logo_url: string | null;
}

/** A login link selects presentation only, never workspace authorization. */
export function loginWorkspaceId(value: string | null): string | null {
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    ? value
    : null;
}

export function loginLogo(brand: LoginBrand | null, officialLogo: string): string | null {
  if (!brand || brand.name.trim().toUpperCase() === "LUMATEK TECHNOLOGY") return officialLogo;
  return brand.logo_url || null;
}