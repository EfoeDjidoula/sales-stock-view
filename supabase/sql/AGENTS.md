# supabase/sql

- Audit: server routines log via audit_business_event; log_audit_event only takes the five browser actions; why: other actions raise and abort the RPC.
