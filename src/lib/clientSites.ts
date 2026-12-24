/** A client row is either a main account or, when parent_client_id is set, one of its delivery sites. */
export interface SiteClient { id: string; name: string; parent_client_id?: string | null }

const byName = (a: SiteClient, b: SiteClient) => a.name.localeCompare(b.name, "fr");

export const accountClients = <T extends SiteClient>(clients: T[]) => clients.filter((c) => !c.parent_client_id);
export const sitesOf = <T extends SiteClient>(clients: T[], accountId: string) => clients.filter((c) => c.parent_client_id === accountId).sort(byName);

/** Existing clients that may become a site of this account: main accounts other than itself that have no site of their own (one level only). */
export const attachableClients = <T extends SiteClient>(clients: T[], accountId: string) =>
  clients.filter((c) => !c.parent_client_id && c.id !== accountId && !clients.some((s) => s.parent_client_id === c.id)).sort(byName);

/** "Compte — Site" for a site, the plain name for a main account. */
export function clientDestinationLabel(clients: SiteClient[], id: string | null | undefined) {
  const c = clients.find((x) => x.id === id);
  if (!c) return "—";
  const account = c.parent_client_id ? clients.find((x) => x.id === c.parent_client_id) : undefined;
  return account ? `${account.name} — ${c.name}` : c.name;
}

export const clientDestinations = (clients: SiteClient[]) =>
  clients.map((c) => ({ id: c.id, label: clientDestinationLabel(clients, c.id) })).sort((a, b) => a.label.localeCompare(b.label, "fr"));

/** Accounts in name order, each followed by its sites; a site whose account is not listed stays visible on its own. */
export function clientsBySite<T extends SiteClient>(clients: T[]): (T & { isSite: boolean; siteCount: number })[] {
  const ids = new Set(clients.map((c) => c.id));
  const roots = clients.filter((c) => !c.parent_client_id || !ids.has(c.parent_client_id)).sort(byName);
  return roots.flatMap((r) => {
    const sites = r.parent_client_id ? [] : sitesOf(clients, r.id);
    return [{ ...r, isSite: !!r.parent_client_id, siteCount: sites.length }, ...sites.map((s) => ({ ...s, isSite: true, siteCount: 0 }))];
  });
}
