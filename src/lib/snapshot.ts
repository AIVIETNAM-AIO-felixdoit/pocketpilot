import { averageByCategory, detectHabits, detectRecurring, forecastMonth, healthScore, summarizeMonth } from "./analytics";
import { CATEGORIES } from "./categories";
import { monthKey, todayISO } from "./format";
import type { AppState } from "./types";

/**
 * Compact, privacy-friendly summary sent to the AI: aggregates + the last 40 transactions,
 * instead of the whole history.
 */
export function buildSnapshot(state: AppState, month = monthKey(todayISO())): string {
  const s = summarizeMonth(state.transactions, month);
  const f = forecastMonth(s, state.settings);
  const recurring = detectRecurring(state.transactions);
  const habits = detectHabits(state.transactions, month);
  const score = healthScore(s, f, state.settings, recurring);
  const avg = averageByCategory(state.transactions);

  const label = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id;
  const r = (n: number) => Math.round(n);

  const prevMonths = [...new Set(state.transactions.map((t) => monthKey(t.date)))]
    .filter((m) => m < month)
    .sort()
    .slice(-3)
    .map((m) => {
      const ps = summarizeMonth(state.transactions, m);
      return { month: m, spent: r(ps.spent), income: r(ps.income) };
    });

  const data = {
    today: todayISO(),
    student: state.settings.name || "the student",
    currency: state.settings.currency,
    monthlyBudget: state.settings.monthlyBudget,
    expectedMonthlyIncome: state.settings.monthlyIncome,
    month,
    thisMonth: {
      spentSoFar: r(s.spent),
      incomeSoFar: r(s.income),
      dayOfMonth: s.asOfDay,
      daysInMonth: s.daysInMonth,
      projectedEndOfMonthSpend: r(f.projected),
      remainingBudget: r(f.remainingBudget),
      safeToSpendPerDay: r(f.safeToSpendToday),
      byCategory: Object.fromEntries(
        Object.entries(s.byCategory)
          .filter(([k, v]) => k !== "income" && v > 0)
          .map(([k, v]) => [label(k), r(v)]),
      ),
    },
    previousMonths: prevMonths,
    averageMonthlySpendByCategory: Object.fromEntries(Object.entries(avg).map(([k, v]) => [label(k), r(v ?? 0)])),
    recurringCharges: recurring.map((x) => ({ merchant: x.merchant, amount: r(x.amount), category: label(x.category) })),
    frequentHabitsThisMonth: habits.slice(0, 6).map((h) => ({ merchant: h.merchant, times: h.count, total: r(h.total) })),
    goals: state.goals.map((g) => ({ name: g.name, target: g.target, saved: g.saved, deadline: g.deadline ?? null })),
    ruleBasedHealthScore: score.score,
    recentTransactions: state.transactions.slice(0, 40).map((t) => ({
      date: t.date,
      amount: t.amount,
      type: t.type,
      category: label(t.category),
      merchant: t.merchant,
    })),
  };
  return JSON.stringify(data);
}
