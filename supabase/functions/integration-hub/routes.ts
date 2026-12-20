// The LUMATEK approval binds a connector to its host AND to the exact paths it may call.
// Must stay aligned with public.integration_routes in the database.
const SAFE_PATH = /^\/[A-Za-z0-9._~/?&=%-]*$/;
const ROUTE_KEYS = ["test_path", "pull_path"] as const;

export function routesApproved(config: Record<string, unknown> | null, approved: unknown): boolean {
  if (!approved || typeof approved !== "object") return false;
  const a = approved as Record<string, unknown>;
  return ROUTE_KEYS.every((k) => {
    const p = String(config?.[k] ?? "/");
    return SAFE_PATH.test(p) && !p.includes("//") && !p.includes("..") && a[k] === p;
  });
}
