// The service fee added on top of every payment: FEE_FLAT dollars + FEE_PERCENT of the gift, at least FEE_MIN dollars.
// Defaults: 5% + $0.99, no minimum. Set FEE_PERCENT and FEE_FLAT to 0 in Vercel to turn the fee off.
const num = (name, def, max) => {
  const v = String(process.env[name] ?? '').trim();
  const n = v === '' ? def : Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : def;
};
export const feeRule = () => ({ pct: num('FEE_PERCENT', 5, 50), min: num('FEE_MIN', 0, 20), flat: num('FEE_FLAT', 0.99, 20) });
// Fee in cents for a gift of `amount` whole dollars.
export const feeCents = (amount, r = feeRule()) => (r.pct > 0 || r.flat > 0 ? Math.max(Math.round(r.min * 100), Math.round((r.flat || 0) * 100 + amount * r.pct)) : 0);
