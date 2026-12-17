export function computeCustomerScore({
  totalOrders = 0,
  deliveredOrders = 0,
  cancelledOrders = 0,
  codRefusals = 0,
} = {}) {
  const total = Math.max(0, Math.floor(Number(totalOrders) || 0));
  const delivered = Math.max(0, Math.floor(Number(deliveredOrders) || 0));
  const cancelled = Math.max(0, Math.floor(Number(cancelledOrders) || 0));
  const refusals = Math.max(0, Math.floor(Number(codRefusals) || 0));

  let score = 70;
  score += Math.min(30, delivered * 6);
  score -= Math.min(45, cancelled * 12);
  score -= Math.min(60, refusals * 25);

  if (total >= 3 && delivered === total && cancelled === 0 && refusals === 0) {
    score = Math.min(100, score + 10);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  let riskTier = "neutral";
  if (score >= 80 && refusals === 0) {
    riskTier = "trusted";
  } else if (score < 35 || refusals >= 2) {
    riskTier = "high_risk";
  } else if (score < 55 || refusals >= 1) {
    riskTier = "watch";
  }

  return {
    total_orders: total,
    delivered_orders: delivered,
    cancelled_orders: cancelled,
    cod_refusals: refusals,
    score,
    risk_tier: riskTier,
    cod_blocked: refusals >= 3 || score < 20,
  };
}

export function buildCustomerKey({ userId = null, email = "", phoneNorm = "" } = {}) {
  if (userId) return `user:${userId}`;
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (cleanEmail) return `email:${cleanEmail}`;
  const cleanPhone = String(phoneNorm || "").trim();
  if (cleanPhone) return `phone:${cleanPhone}`;
  return "";
}
