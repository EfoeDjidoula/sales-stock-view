- Tenant subdomains: <slug>.lumatek-tech.com picks login branding (login_branding_by_slug) and the active tenant among RLS-visible ones via hostWorkspaceSlug (tested); ?tenant= stays the fallback; why: readable URLs, no access granted.

- menuAliases normalizes retired menu URLs while preserving tenant/country and destination subtab; authorization remains in Index and each module. Why: old bookmarks never grant new rights.
