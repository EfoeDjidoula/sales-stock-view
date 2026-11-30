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

export function logoutWelcomeUrl(workspace: string | null): string {
  const id = resolveLoginWorkspace(workspace);
  return id ? `/auth?tenant=${encodeURIComponent(id)}` : "/auth";
}

export function loginLogo(brand: LoginBrand | null, officialLogo: string): string | null {
  if (!brand || brand.name.trim().toUpperCase() === "LUMATEK TECHNOLOGY") return officialLogo;
  return brand.logo_url || null;
}