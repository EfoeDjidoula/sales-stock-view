- Tenant subdomains: <slug>.lumatek-tech.com picks login branding (login_branding_by_slug) and the active tenant among RLS-visible ones via hostWorkspaceSlug (tested); ?tenant= stays the fallback; why: readable URLs, no access granted.

- menuAliases normalizes retired menu URLs while preserving tenant/country and destination subtab; authorization remains in Index and each module. Why: old bookmarks never grant new rights.

- Excel exports: every workbook is written through styledBuffer (src/lib/excelStyle.ts, tested): brand-coloured titles/headers/totals plus a first "Synthèse visuelle" sheet whose charts are PNG images (excelCharts.ts, exceljs has no native charts); cell values are never changed; keepLayout for files re-read by the import, dashboard:false for official perequation forms and never on the grid import template. Why: one look for all exports without breaking imports or official layouts.
