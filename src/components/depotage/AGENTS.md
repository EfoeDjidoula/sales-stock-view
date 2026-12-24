- Reception UI uses separate station/B2B tabs, mounts site deliveries only in the B2B tab and retains station-assignment restrictions; why: separate flows without changing stock rules.
- The retired test depotages register is not read or displayed; why: only validated logistics receptions belong in the operational screen.

- DepotageModule hosts station reception and history within one menu, reusing LogisticsModule dischargesOnly; B2B and station-assignment gates remain unchanged. Why: one manager workflow without new stock or validation writes.

- B2B site reception reversal: only via logistics_site_delivery_reverse (supplies.validate, reason, per trip+site; refused once invoiced or once a consignee signature exists, a designated consignee alone does not block): immutable logistics_delivery_reversals snapshot + trip event, removes the delivery and its uninvoiced b2b_consumptions, reopens a delivered trip to unloading; tested in supabase/sql/site_delivery_reverse_tests.sql. Why: same traceable correction as station discharges, no silent edit.
