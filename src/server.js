const express = require("express");
const { PayoutSystem } = require("./payoutSystem");

const app = express();
const system = new PayoutSystem();
app.use(express.json());
app.use(express.static("public"));

app.get("/health", (_req, res) => res.json({ status: "ok" }));

app.post("/api/sales", (req, res) => {
  try { res.status(201).json(system.createSale(req.body)); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

app.get("/api/sales", (req, res) => res.json(system.listSales(req.query.userId)));

app.post("/api/payouts/advance", (req, res) => {
  try {
    const payouts = system.processAdvancePayouts(req.body?.userId);
    res.json({ count: payouts.length, payouts });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.patch("/api/sales/:id/reconcile", (req, res) => {
  try { res.json(system.reconcileSale(req.params.id, req.body.status)); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

app.get("/api/users/:userId/wallet", (req, res) =>
  res.json(system.getWallet(req.params.userId))
);

app.post("/api/users/:userId/withdrawals", (req, res) => {
  try { res.status(201).json(system.withdraw(req.params.userId, req.body.amount)); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

app.patch("/api/payouts/:id/status", (req, res) => {
  try { res.json(system.updatePayoutStatus(req.params.id, req.body.status)); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

app.get("/api/payouts", (req, res) => res.json(system.listPayouts(req.query.userId)));

const port = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(port, () => console.log(`Payout API running on http://localhost:${port}`));
}

module.exports = { app, system };
