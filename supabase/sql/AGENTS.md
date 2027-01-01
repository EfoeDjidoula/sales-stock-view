# supabase/sql

- Audit: server routines log via audit_business_event; log_audit_event only takes the five browser actions; why: other actions raise and abort the RPC.
- Multi-company users: live access tables hold only the company in use; other companies' rights are parked in user_tenant_memberships and swapped by workspace_switch (attach/detach = platform admin); why: tenant-agnostic RLS helpers stay correct, rights never union.
