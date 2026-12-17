export function approvedWebhookUrl(raw: string, allowedHosts: readonly string[]): string | null {
  try {
    const url = new URL(raw.trim());
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (url.port && url.port !== "443") return null;
    if (!allowedHosts.some((allowed) => allowed.toLowerCase() === host)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export async function postApprovedWebhook(
  raw: string,
  allowedHosts: readonly string[],
  init: RequestInit,
  send: typeof fetch = fetch,
): Promise<Response | null> {
  const destination = approvedWebhookUrl(raw, allowedHosts);
  if (!destination) return null;
  return send(destination, { ...init, redirect: "manual" });
}
