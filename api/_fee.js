// The service fee added on top of every payment: FEE_FLAT dollars + FEE_PERCENT of the gift, at least FEE_MIN dollars.
// Defaults: 10% with a $1.50 minimum and no flat part. Set FEE_PERCENT and FEE_FLAT to 0 in Vercel to turn the fee off.
const num = (name, def, max) => {
  const v = String(process.env[name] ?? '').trim();
  const n = v === '' ? def : Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : def;
};
export const feeRule = () => ({ pct: num('FEE_PERCENT', 10, 50), min: num('FEE_MIN', 1.5, 20), flat: num('FEE_FLAT', 0, 20) });
// Fee in cents for a gift of `amount` whole dollars.
export const feeCents = (amount, r = feeRule()) => (r.pct > 0 || r.flat > 0 ? Math.max(Math.round(r.min * 100), Math.round((r.flat || 0) * 100 + amount * r.pct)) : 0);
