- CustomerOrdersModule owns the order register inside CustomerCommerceModule; historic OrdersModule/orders remain unused and preserved. Why: customer commitments must not be confused with procurement history.
- Customer order writes use b2b_customer_order_action; read balances from b2b_customer_order_overview, and attach one order line per client load via logistics_set_loads. Why: server reservations and actual confirmed receipts decide available and delivered quantities, not browser state.

- CustomerCommerceModule groups orders and client proformas with independent permissions and the proforma module gate. Why: grouping never grants access.
- Client proformas use customer_proforma_action and frozen server-priced snapshots; emitted PDFs are private immutable storage objects, downloaded authenticated. Conversion requires a real BC reference and orders.create. Why: offers are persistent, never procurement or stock movements.
