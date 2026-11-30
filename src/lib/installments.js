import { addDays, isoDate } from "@/lib/format";

export const MIN_INSTALLMENT_TOTAL = 1000;
export const MAX_PENDING_PLANS = 3;

export function downPercentFor(trust = 70) {
  if (trust >= 80) return 20;
  if (trust >= 65) return 30;
  return 40;
}

export function calcEstimate(machine, { acres = 0, hours = 0, withOperator = true } = {}) {
  if (!machine) return null;
  const useAcres = Number(acres) > 0;
  const qty = useAcres ? Number(acres) : Math.max(1, Number(hours) || 2);
  const unitRate = useAcres ? (machine.priceAcre || 1500) : (machine.priceHour || 600);
  const base = Math.round(qty * unitRate);
  const operator = withOperator && machine.operator ? Math.round(qty * (useAcres ? 150 : 80)) : 0;
  const fuel = machine.fuelIncluded ? 0 : Math.round(base * 0.12);
  const fee = Math.round(base * 0.03);
  const rentTotal = base + operator + fuel + fee;
  const deposit = machine.deposit ?? 1000;
  return { base, operator, fuel, fee, rentTotal, deposit };
}

export function buildInstallments(total, count = 3, { trust = 70, harvestDate, mode = "harvest" } = {}) {
  const pct = downPercentFor(trust);
  const down = Math.round((total * pct) / 100);
  const remaining = Math.max(0, total - down);
  const n = Math.max(1, Number(count) || 3);
  const perInstallment = Math.floor(remaining / n);
  const remainder = remaining - perInstallment * n;
  const start = harvestDate ? new Date(harvestDate) : addDays(new Date(), 90);
  const stepDays = mode === "monthly" ? 30 : 45;

  const installments = Array.from({ length: n }, (_, i) => ({
    seq: i + 1,
    amount: perInstallment + (i === n - 1 ? remainder : 0),
    dueDate: isoDate(addDays(start, i * stepDays)),
    status: "pending",
  }));

  return { down, downPercent: pct, remaining, installments };
}

export function nextDue(plan) {
  return (plan?.installments || []).find((r) => r.status !== "paid") || null;
}

export function totalAmount(plan) {
  const instSum = (plan?.installments || []).reduce((s, r) => s + (r.amount || 0), 0);
  return (plan?.down || 0) + instSum;
}

export function paidAmount(plan) {
  const paidInst = (plan?.installments || [])
    .filter((r) => r.status === "paid")
    .reduce((s, r) => s + (r.amount || 0), 0);
  return (plan?.down || 0) + paidInst;
}

export function planStatus(plan) {
  if (!plan?.installments?.length) return "active";
  if (plan.installments.every((r) => r.status === "paid")) return "completed";
  const today = isoDate(new Date());
  const hasOverdue = plan.installments.some((r) => r.status !== "paid" && r.dueDate < today);
  return hasOverdue ? "overdue" : "active";
}
