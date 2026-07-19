const test = require("node:test");
const assert = require("node:assert/strict");
const { PayoutSystem } = require("../src/payoutSystem");

test("assignment example: advances are idempotent and final payout is 68", () => {
  const s = new PayoutSystem();
  const sales = [1,2,3].map(() => s.createSale({ userId: "john_doe", brand: "brand_1", earning: 40 }));
  const advances = s.processAdvancePayouts("john_doe");
  assert.equal(advances.reduce((a,p)=>a+p.amount,0), 12);
  assert.equal(s.processAdvancePayouts("john_doe").length, 0);

  s.reconcileSale(sales[0].id, "rejected");
  s.reconcileSale(sales[1].id, "approved");
  s.reconcileSale(sales[2].id, "approved");
  assert.equal(s.getWallet("john_doe").withdrawableBalance, 68);
});

test("failed withdrawal is credited back and can be retried", () => {
  const s = new PayoutSystem();
  const sale = s.createSale({ userId: "u1", brand: "brand_1", earning: 100 });
  s.reconcileSale(sale.id, "approved");
  const p = s.withdraw("u1", 100);
  assert.equal(s.getWallet("u1").withdrawableBalance, 0);
  s.updatePayoutStatus(p.id, "failed");
  assert.equal(s.getWallet("u1").withdrawableBalance, 100);
  assert.doesNotThrow(() => s.withdraw("u1", 100));
});

test("24 hour restriction applies after a successful/active withdrawal", () => {
  const s = new PayoutSystem();
  const sale = s.createSale({ userId: "u2", brand: "brand_1", earning: 200 });
  s.reconcileSale(sale.id, "approved");
  const now = new Date("2026-01-01T00:00:00Z");
  s.withdraw("u2", 50, now);
  assert.throws(() => s.withdraw("u2", 50, new Date("2026-01-01T23:00:00Z")), /24 hours/);
  assert.doesNotThrow(() => s.withdraw("u2", 50, new Date("2026-01-02T00:00:00Z")));
});
