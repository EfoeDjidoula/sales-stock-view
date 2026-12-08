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

// Presentation only: never use this key to select an authorized workspace.
const LAST_WORKSPACE_KEY = "lumatek.lastActiveTenantId";

export function rememberLoginWorkspace(value: string | null): void {
  const id = loginWorkspaceId(value);
  if (!id) return;
  try { localStorage.setItem(LAST_WORKSPACE_KEY, id); } catch { /* Storage may be disabled. */ }
}

export function resolveLoginWorkspace(workspace: string | null): string | null {
  const explicit = loginWorkspaceId(workspace);
  if (explicit) return explicit;
  try { return loginWorkspaceId(localStorage.getItem(LAST_WORKSPACE_KEY)); }
  catch { return null; }
}

/** Root domain whose subdomains name a workspace (yatt.lumatek-tech.com → "yatt"). */
export const TENANT_ROOT_DOMAIN = "lumatek-tech.com";
const RESERVED_SUBDOMAINS = new Set(["www", "app", "api", "admin", "mail"]);

/** Presentation hint only: the workspace slug carried by the host name, if any. */
export function hostWorkspaceSlug(hostname: string | null | undefined): string | null {
  const host = (hostname || "").toLowerCase().replace(/\.$/, "");
  const suffix = `.${TENANT_ROOT_DOMAIN}`;
  if (!host.endsWith(suffix)) return null;
  const label = host.slice(0, -suffix.length);
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label) || RESERVED_SUBDOMAINS.has(label)) return null;
  return label;
}

export const currentHostSlug = (): string | null =>
  typeof window === "undefined" ? null : hostWorkspaceSlug(window.location.hostname);

export function logoutWelcomeUrl(workspace: string | null): string {
  if (currentHostSlug()) return "/auth";
  const id = resolveLoginWorkspace(workspace);
  return id ? `/auth?tenant=${encodeURIComponent(id)}` : "/auth";
}

export function loginLogo(brand: LoginBrand | null, officialLogo: string): string | null {
  if (!brand || brand.name.trim().toUpperCase() === "LUMATEK TECHNOLOGY") return officialLogo;
  return brand.logo_url || null;
}