const crypto = require("crypto");

const SALE_STATUS = Object.freeze({
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
});

const PAYOUT_STATUS = Object.freeze({
  INITIATED: "initiated",
  SUCCESS: "success",
  FAILED: "failed",
  REJECTED: "rejected",
  CANCELLED: "cancelled",
});

const roundMoney = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

class PayoutSystem {
  constructor() {
    this.sales = new Map();
    this.wallets = new Map();
    this.payouts = new Map();
    this.advanceBySale = new Map(); // saleId -> successful advance payout id
  }

  ensureWallet(userId) {
    if (!this.wallets.has(userId)) {
      this.wallets.set(userId, {
        userId,
        withdrawableBalance: 0,
        lastWithdrawalAt: null,
      });
    }
    return this.wallets.get(userId);
  }

  createSale({ userId, brand, earning }) {
    if (!userId || !brand || !Number.isFinite(Number(earning)) || Number(earning) < 0) {
      throw new Error("userId, brand and a non-negative earning are required");
    }
    const sale = {
      id: crypto.randomUUID(),
      userId,
      brand,
      status: SALE_STATUS.PENDING,
      earning: roundMoney(earning),
      createdAt: new Date().toISOString(),
      reconciledAt: null,
    };
    this.sales.set(sale.id, sale);
    this.ensureWallet(userId);
    return sale;
  }

  listSales(userId) {
    return [...this.sales.values()].filter(s => !userId || s.userId === userId);
  }

  processAdvancePayouts(userId) {
    const eligible = this.listSales(userId).filter(
      s => s.status === SALE_STATUS.PENDING && !this.advanceBySale.has(s.id)
    );
    const results = [];
    for (const sale of eligible) {
      const amount = roundMoney(sale.earning * 0.10);
      // In production the external transfer and DB state use an idempotency key/transaction.
      const payout = {
        id: crypto.randomUUID(),
        userId: sale.userId,
        type: "advance",
        saleId: sale.id,
        amount,
        status: PAYOUT_STATUS.SUCCESS,
        idempotencyKey: `advance:${sale.id}`,
        createdAt: new Date().toISOString(),
      };
      this.payouts.set(payout.id, payout);
      this.advanceBySale.set(sale.id, payout.id);
      results.push(payout);
    }
    return results;
  }

  getAdvancePaid(saleId) {
    const id = this.advanceBySale.get(saleId);
    if (!id) return 0;
    const payout = this.payouts.get(id);
    return payout?.status === PAYOUT_STATUS.SUCCESS ? payout.amount : 0;
  }

  reconcileSale(saleId, status) {
    const sale = this.sales.get(saleId);
    if (!sale) throw new Error("Sale not found");
    if (![SALE_STATUS.APPROVED, SALE_STATUS.REJECTED].includes(status)) {
      throw new Error("Reconciliation status must be approved or rejected");
    }
    if (sale.status !== SALE_STATUS.PENDING) {
      throw new Error("Sale has already been reconciled");
    }

    const advancePaid = this.getAdvancePaid(saleId);
    const adjustment = status === SALE_STATUS.APPROVED
      ? roundMoney(sale.earning - advancePaid)
      : roundMoney(-advancePaid);

    sale.status = status;
    sale.reconciledAt = new Date().toISOString();

    const wallet = this.ensureWallet(sale.userId);
    wallet.withdrawableBalance = roundMoney(wallet.withdrawableBalance + adjustment);

    return { sale, advancePaid, finalAdjustment: adjustment, wallet };
  }

  withdraw(userId, amount, now = new Date()) {
    const wallet = this.ensureWallet(userId);
    amount = roundMoney(amount);
    if (!(amount > 0)) throw new Error("Withdrawal amount must be greater than zero");
    if (amount > wallet.withdrawableBalance) throw new Error("Insufficient withdrawable balance");

    if (wallet.lastWithdrawalAt) {
      const elapsed = now.getTime() - new Date(wallet.lastWithdrawalAt).getTime();
      if (elapsed < 24 * 60 * 60 * 1000) {
        throw new Error("Only one withdrawal is allowed every 24 hours");
      }
    }

    wallet.withdrawableBalance = roundMoney(wallet.withdrawableBalance - amount);
    wallet.lastWithdrawalAt = now.toISOString();

    const payout = {
      id: crypto.randomUUID(),
      userId,
      type: "withdrawal",
      amount,
      status: PAYOUT_STATUS.INITIATED,
      refunded: false,
      createdAt: now.toISOString(),
    };
    this.payouts.set(payout.id, payout);
    return payout;
  }

  updatePayoutStatus(payoutId, status) {
    const payout = this.payouts.get(payoutId);
    if (!payout) throw new Error("Payout not found");
    if (!Object.values(PAYOUT_STATUS).includes(status)) throw new Error("Invalid payout status");

    const recoverable = [
      PAYOUT_STATUS.FAILED,
      PAYOUT_STATUS.REJECTED,
      PAYOUT_STATUS.CANCELLED,
    ];

    payout.status = status;
    if (payout.type === "withdrawal" && recoverable.includes(status) && !payout.refunded) {
      const wallet = this.ensureWallet(payout.userId);
      wallet.withdrawableBalance = roundMoney(wallet.withdrawableBalance + payout.amount);
      // Failure recovery allows another withdrawal for the returned amount.
      wallet.lastWithdrawalAt = null;
      payout.refunded = true;
    }
    return payout;
  }

  getWallet(userId) {
    return this.ensureWallet(userId);
  }

  listPayouts(userId) {
    return [...this.payouts.values()].filter(p => !userId || p.userId === userId);
  }
}

module.exports = { PayoutSystem, SALE_STATUS, PAYOUT_STATUS };
