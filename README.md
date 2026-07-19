# User Payout Management System — JavaScript

Complete JavaScript/Node.js implementation for the SDE Intern LLD assignment.

## Features
- Pending affiliate sales
- 10% advance payout for eligible pending sales
- Idempotent advance payout: a sale cannot receive the advance twice
- Admin reconciliation to approved/rejected
- Approved adjustment = earning - advance paid
- Rejected adjustment = -advance paid
- User withdrawable wallet balance
- One withdrawal per 24 hours
- Failed/cancelled/rejected withdrawal recovery
- Recovery is idempotent (no double refund)
- REST APIs
- Automated tests
- LLD, schema, relationships, edge cases and trade-offs

## Run
Requires Node.js 18+.

```bash
npm install
npm start
```

Server: http://localhost:3000

Development:
```bash
npm run dev
```

Tests:
```bash
npm test
```

## APIs
- POST `/api/sales`
- GET `/api/sales?userId=john_doe`
- POST `/api/payouts/advance`
- PATCH `/api/sales/:id/reconcile`
- GET `/api/users/:userId/wallet`
- POST `/api/users/:userId/withdrawals`
- PATCH `/api/payouts/:id/status`
- GET `/api/payouts?userId=john_doe`
- GET `/health`

### Create sale
```json
{"userId":"john_doe","brand":"brand_1","earning":40}
```

### Run advance job
```json
{"userId":"john_doe"}
```

### Reconcile
```json
{"status":"approved"}
```

### Withdraw
```json
{"amount":68}
```

### Failed payout recovery
```json
{"status":"failed"}
```

## LLD

### Entities
**Sale**: id, userId, brand, status, earning, createdAt, reconciledAt.

**Wallet**: userId, withdrawableBalance, lastWithdrawalAt.

**Payout**: id, userId, type (advance/withdrawal), saleId (for advance), amount, status, idempotencyKey, refunded, createdAt.

### Services/classes
`PayoutSystem` owns the domain operations:
1. `createSale`
2. `processAdvancePayouts`
3. `reconcileSale`
4. `withdraw`
5. `updatePayoutStatus`

The Express layer only validates HTTP flow and delegates business rules to the domain service.

## Production Database Schema

```sql
CREATE TABLE users (
  id VARCHAR(100) PRIMARY KEY
);

CREATE TABLE sales (
  id UUID PRIMARY KEY,
  user_id VARCHAR(100) NOT NULL REFERENCES users(id),
  brand VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('pending','approved','rejected')),
  earning DECIMAL(12,2) NOT NULL CHECK (earning >= 0),
  created_at TIMESTAMP NOT NULL,
  reconciled_at TIMESTAMP NULL
);

CREATE INDEX idx_sales_user_status ON sales(user_id, status);

CREATE TABLE wallets (
  user_id VARCHAR(100) PRIMARY KEY REFERENCES users(id),
  withdrawable_balance DECIMAL(12,2) NOT NULL DEFAULT 0,
  last_withdrawal_at TIMESTAMP NULL
);

CREATE TABLE payouts (
  id UUID PRIMARY KEY,
  user_id VARCHAR(100) NOT NULL REFERENCES users(id),
  sale_id UUID NULL REFERENCES sales(id),
  type VARCHAR(20) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  status VARCHAR(20) NOT NULL,
  idempotency_key VARCHAR(255) UNIQUE,
  refunded BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL
);

CREATE UNIQUE INDEX unique_advance_per_sale
ON payouts(sale_id, type)
WHERE type = 'advance' AND status = 'success';
```

### Relationships
- User 1:N Sales
- User 1:1 Wallet
- User 1:N Payouts
- Sale 0:1 successful Advance Payout

## Workflows

### Advance
Select pending sales without a successful advance. Transfer 10%. A unique idempotency key (`advance:<saleId>`) prevents duplicate processing. In production, lock rows/use a DB transaction and send the same idempotency key to the payment provider.

### Reconciliation
Approved: wallet += earning - advance.
Rejected: wallet += -advance.
The transition is allowed only from pending, preventing duplicate reconciliation.

### Withdrawal
Validate positive amount, sufficient balance and 24-hour rule. Debit balance and create an initiated payout.

### Failed Payout Recovery
For failed/rejected/cancelled withdrawal payouts, credit the amount back once. The `refunded` flag prevents duplicate credits and the user may retry the recovered amount.

## Edge Cases
- Duplicate advance job: skipped.
- Concurrent advance workers: production DB unique constraint + transaction.
- Duplicate reconciliation: rejected.
- Invalid status: rejected.
- Negative earning/withdrawal: rejected.
- Insufficient balance: rejected.
- Withdrawal inside 24 hours: rejected.
- Repeated failure webhook: no double refund.
- Money precision: production uses DECIMAL; implementation rounds to two decimals.
- External payment timeout: persist payout intent and reconcile asynchronously using provider idempotency keys/webhooks.
- Concurrent withdrawals: production should lock wallet row (`SELECT ... FOR UPDATE`) in one transaction.

## Trade-offs
This submission uses an in-memory repository to stay dependency-light and immediately runnable. The included relational schema is the recommended production persistence model. For deployment, replace Maps with PostgreSQL repositories while keeping the same service/API boundaries. A payment provider adapter should handle real transfers and webhook verification.

## GitHub push
```bash
git init
git add .
git commit -m "Complete SDE Intern payout management assignment"
git branch -M main
git remote add origin https://github.com/TusharJangid18/user-payout-management-system.git
git push -u origin main
```


## Interactive Browser Demo
After `npm start`, open `http://localhost:3000`. Use the buttons in order to demonstrate Before Reconciliation, 10% Advance, After Reconciliation, ₹68 Final Payout, Withdrawal, and Failed Payout Recovery.
