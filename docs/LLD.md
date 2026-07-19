# Low-Level Design
Architecture: Express API -> domain service -> persistence abstraction.

Entities: User, Sale, Wallet, Payout.
Relationships: User 1:N Sales, User 1:1 Wallet, User 1:N Payouts, Sale 0:1 successful advance.

Advance workflow: pending sales receive 10%; sale-level idempotency prevents duplicate successful advances.
Reconciliation: only pending -> approved/rejected. Approved = earning - advance. Rejected = -advance.
Withdrawal: sufficient balance plus one withdrawal per 24 hours.
Recovery: failed/rejected/cancelled withdrawals are credited back exactly once and may be retried.

Edge cases: repeated jobs, repeated failure callbacks, duplicate reconciliation, invalid states, negative inputs, insufficient funds, and 24-hour violations.

Production design: use the SQL schema documented in README with PostgreSQL DECIMAL, transactions and row locking, unique idempotency constraints, payment-provider idempotency keys/webhooks, RBAC, audit logs, retries and monitoring.

Trade-off: this submission is zero-setup and runnable using an in-memory repository; the production relational schema and migration path are documented separately.
