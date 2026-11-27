import { EXPENSE_CATEGORIES } from "./categories";
import { monthKey, toISO } from "./format";
import type { CategoryId, Settings, Transaction } from "./types";

export interface MonthSummary {
  month: string;
  spent: number;
  income: number;
  byCategory: Record<CategoryId, number>;
  daily: { date: string; day: number; spent: number; cumulative: number }[];
  daysInMonth: number;
  /** Day of month treated as "today" (last day for past months). */
  asOfDay: number;
  isCurrent: boolean;
}

export function monthsAvailable(txs: Transaction[]): string[] {
  const set = new Set(txs.map((t) => monthKey(t.date)));
  set.add(monthKey(toISO(new Date())));
  return [...set].sort().reverse();
}

export function summarizeMonth(txs: Transaction[], month: string): MonthSummary {
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const now = new Date();
  const isCurrent = now.getFullYear() === y && now.getMonth() + 1 === m;
  const asOfDay = isCurrent ? now.getDate() : daysInMonth;

  const byCategory = Object.fromEntries(
    [...EXPENSE_CATEGORIES.map((c) => c.id), "income"].map((id) => [id, 0]),
  ) as Record<CategoryId, number>;

  const perDay = new Array(daysInMonth + 1).fill(0);
  let spent = 0;
  let income = 0;
  for (const t of txs) {
    if (monthKey(t.date) !== month) continue;
    if (t.type === "income") {
      income += t.amount;
      byCategory.income += t.amount;
    } else {
      spent += t.amount;
      byCategory[t.category] = (byCategory[t.category] ?? 0) + t.amount;
      const d = Number(t.date.slice(8, 10));
      perDay[d] += t.amount;
    }
  }
  let cum = 0;
  const daily = [];
  for (let d = 1; d <= daysInMonth; d++) {
    cum += perDay[d];
    daily.push({ date: `${month}-${String(d).padStart(2, "0")}`, day: d, spent: perDay[d], cumulative: cum });
  }
  return { month, spent, income, byCategory, daily, daysInMonth, asOfDay, isCurrent };
}

export interface Forecast {
  projected: number;
  burnRate: number;
  safeToSpendToday: number;
  remainingBudget: number;
  daysLeft: number;
  willOverspend: boolean;
  /** Projection line points from asOfDay to end of month. */
  line: { day: number; projected: number }[];
}

/**
 * Forecast end-of-month spend. Rent-like one-off bills skew a naive linear projection,
 * so we separate "fixed" categories (counted once) from "variable" daily spending (extrapolated).
 */
export function forecastMonth(s: MonthSummary, settings: Settings): Forecast {
  const fixedCats: CategoryId[] = ["housing", "education", "subscriptions"];
  const fixed = fixedCats.reduce((a, c) => a + (s.byCategory[c] ?? 0), 0);
  const variable = s.spent - fixed;
  const burnRate = s.asOfDay > 0 ? variable / s.asOfDay : 0;
  const daysLeft = Math.max(0, s.daysInMonth - s.asOfDay);
  const projected = s.spent + burnRate * daysLeft;
  const remainingBudget = settings.monthlyBudget - s.spent;
  const safeToSpendToday = daysLeft > 0 ? Math.max(0, remainingBudget / (daysLeft + (s.isCurrent ? 1 : 0))) : 0;

  const line = [];
  const startCum = s.daily[s.asOfDay - 1]?.cumulative ?? 0;
  for (let d = s.asOfDay; d <= s.daysInMonth; d++) {
    line.push({ day: d, projected: startCum + burnRate * (d - s.asOfDay) });
  }
  return {
    projected,
    burnRate,
    safeToSpendToday,
    remainingBudget,
    daysLeft,
    willOverspend: projected > settings.monthlyBudget,
    line,
  };
}

export interface Recurring {
  merchant: string;
  amount: number;
  occurrences: number;
  category: CategoryId;
  lastDate: string;
}

/** Detect likely subscriptions / recurring charges: same merchant, similar amount, >= 2 different months. */
export function detectRecurring(txs: Transaction[]): Recurring[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of txs) {
    if (t.type !== "expense") continue;
    const key = t.merchant.trim().toLowerCase();
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const out: Recurring[] = [];
  for (const list of groups.values()) {
    const months = new Set(list.map((t) => monthKey(t.date)));
    if (months.size < 2) continue;
    const amounts = list.map((t) => t.amount);
    const avg = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const cat = sorted[sorted.length - 1].category;
    // Utility bills fluctuate; everything else should be (nearly) the same price each time.
    const tolerance = cat === "housing" ? 0.3 : 0.1;
    const similar = amounts.every((a) => Math.abs(a - avg) / avg < tolerance);
    // Subscriptions are trusted after 2 months; other categories need 3 to avoid coincidences.
    const minMonths = cat === "subscriptions" || cat === "housing" ? 2 : 3;
    // Recurring = similar amount each time AND roughly once per month (not daily coffee).
    if (!similar || months.size < minMonths || list.length > months.size * 1.5) continue;
    out.push({
      merchant: sorted[sorted.length - 1].merchant,
      amount: avg,
      occurrences: list.length,
      category: sorted[sorted.length - 1].category,
      lastDate: sorted[sorted.length - 1].date,
    });
  }
  return out.sort((a, b) => b.amount - a.amount);
}

/** Small frequent purchases ("latte factor"): merchants hit >= 4 times in a month. */
export function detectHabits(txs: Transaction[], month: string) {
  const counts = new Map<string, { merchant: string; count: number; total: number; category: CategoryId }>();
  for (const t of txs) {
    if (t.type !== "expense" || monthKey(t.date) !== month) continue;
    const key = t.merchant.trim().toLowerCase();
    const cur = counts.get(key) ?? { merchant: t.merchant, count: 0, total: 0, category: t.category };
    cur.count++;
    cur.total += t.amount;
    counts.set(key, cur);
  }
  return [...counts.values()].filter((c) => c.count >= 4).sort((a, b) => b.total - a.total);
}

export interface WhatIfResult {
  monthlySaving: number;
  horizon: { month: number; baseline: number; withCuts: number }[];
}

/** Project cumulative savings over `months` if the user trims each category by cuts[cat] percent. */
export function simulateWhatIf(
  avgByCategory: Partial<Record<CategoryId, number>>,
  cuts: Partial<Record<CategoryId, number>>,
  monthlyIncome: number,
  months: number,
  startingSaved: number,
): WhatIfResult {
  const baselineSpend = Object.values(avgByCategory).reduce((a, b) => a + (b ?? 0), 0);
  let monthlySaving = 0;
  for (const [cat, pct] of Object.entries(cuts)) {
    monthlySaving += ((avgByCategory[cat as CategoryId] ?? 0) * (pct ?? 0)) / 100;
  }
  const baselineNet = monthlyIncome - baselineSpend;
  const horizon = [];
  for (let i = 0; i <= months; i++) {
    horizon.push({
      month: i,
      baseline: startingSaved + Math.max(0, baselineNet) * i,
      withCuts: startingSaved + Math.max(0, baselineNet + monthlySaving) * i,
    });
  }
  return { monthlySaving, horizon };
}

/** Average monthly spend per category across all months with data (excluding empty current month). */
export function averageByCategory(txs: Transaction[]): Partial<Record<CategoryId, number>> {
  const months = new Set(txs.filter((t) => t.type === "expense").map((t) => monthKey(t.date)));
  const n = Math.max(1, months.size);
  const totals: Partial<Record<CategoryId, number>> = {};
  for (const t of txs) {
    if (t.type !== "expense") continue;
    totals[t.category] = (totals[t.category] ?? 0) + t.amount;
  }
  for (const k of Object.keys(totals) as CategoryId[]) totals[k] = (totals[k] ?? 0) / n;
  return totals;
}

/** 0-100 financial health score; transparent, rule-based (shown alongside the AI report). */
export function healthScore(s: MonthSummary, f: Forecast, settings: Settings, recurring: Recurring[]): {
  score: number;
  parts: { label: string; points: number; max: number }[];
} {
  const budget = settings.monthlyBudget || 1;
  const income = Math.max(settings.monthlyIncome, s.income) || 1;
  const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
  // Full marks at <= 85% of budget, zero at >= 130%.
  const budgetPts = Math.round(clamp01((1.3 - f.projected / budget) / 0.45) * 40);
  // Saving rate: zero at -10% (spending more than you earn), full marks at the 20% target.
  const savingsRate = (income - f.projected) / income;
  const savingsPts = Math.round(clamp01((savingsRate + 0.1) / 0.3) * 30);
  // Subscriptions: full marks under 5% of income, zero at 15%.
  const subsTotal = recurring.filter((r) => r.category === "subscriptions").reduce((a, r) => a + r.amount, 0);
  const subsPts = Math.round(clamp01((0.15 - subsTotal / income) / 0.1) * 15);
  const fun = (s.byCategory.entertainment ?? 0) + (s.byCategory.shopping ?? 0);
  const wantsPts = Math.round(Math.max(0, Math.min(1, 1.5 - fun / Math.max(1, s.spent) / 0.3)) * 15);
  const parts = [
    { label: "On track with budget", points: budgetPts, max: 40 },
    { label: "Saving rate (target 20%)", points: savingsPts, max: 30 },
    { label: "Subscriptions under control", points: subsPts, max: 15 },
    { label: "Wants vs needs balance", points: wantsPts, max: 15 },
  ];
  return { score: parts.reduce((a, p) => a + p.points, 0), parts };
}
