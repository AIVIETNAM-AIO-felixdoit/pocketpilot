"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Cell,
} from "recharts";
import { Repeat, Sparkles, Coffee, TrendingUp, Wallet, CalendarClock, Gauge } from "lucide-react";
import { detectHabits, detectRecurring, forecastMonth, healthScore, monthsAvailable, summarizeMonth } from "@/lib/analytics";
import { categoryMeta, EXPENSE_CATEGORIES } from "@/lib/categories";
import { formatMoney, monthLabel } from "@/lib/format";
import { useStore } from "@/lib/store";
import { Card, CardTitle, ProgressBar, StatusPill, type Status } from "./ui";
import { TooltipBox } from "./ChartTooltip";
import { InsightsPanel } from "./InsightsPanel";

export function Dashboard({ aiReady, goTo }: { aiReady: boolean; goTo: (tab: string) => void }) {
  const { state } = useStore();
  const { settings, transactions } = state;
  const cur = settings.currency;
  const months = useMemo(() => monthsAvailable(transactions), [transactions]);
  const [month, setMonth] = useState(months[0]);

  const s = useMemo(() => summarizeMonth(transactions, month), [transactions, month]);
  const f = useMemo(() => forecastMonth(s, settings), [s, settings]);
  const recurring = useMemo(() => detectRecurring(transactions), [transactions]);
  const habits = useMemo(() => detectHabits(transactions, month), [transactions, month]);
  const score = useMemo(() => healthScore(s, f, settings, recurring), [s, f, settings, recurring]);

  const budgetStatus: Status = f.projected > settings.monthlyBudget ? "bad" : f.projected > settings.monthlyBudget * 0.9 ? "warn" : "good";
  const scoreStatus: Status = score.score >= 70 ? "good" : score.score >= 45 ? "warn" : "bad";

  const chartData = s.daily.map((d) => {
    const proj = f.line.find((p) => p.day === d.day);
    return {
      day: d.day,
      actual: d.day <= s.asOfDay ? d.cumulative : null,
      projected: s.isCurrent && proj ? proj.projected : null,
      spentToday: d.spent,
    };
  });

  const catData = EXPENSE_CATEGORIES.map((c) => ({ id: c.id, name: c.label, value: s.byCategory[c.id] ?? 0, color: c.colorVar, emoji: c.emoji }))
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);

  const subs = recurring.filter((r) => r.category === "subscriptions");
  const subsTotal = subs.reduce((a, r) => a + r.amount, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {settings.name ? `Hi ${settings.name} 👋` : "Your money, at a glance"}
          </h1>
          <p className="text-sm text-ink-3">
            {s.isCurrent ? `Day ${s.asOfDay} of ${s.daysInMonth} · ${f.daysLeft} days left this month` : monthLabel(month)}
          </p>
        </div>
        <select
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded-xl border border-line bg-surface px-3 py-2 text-sm"
          aria-label="Month"
        >
          {months.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
            </option>
          ))}
        </select>
      </div>

      {/* Hero stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="relative overflow-hidden">
          <div className="flex items-center gap-2 text-[13px] font-medium text-ink-2">
            <Wallet size={15} aria-hidden /> {s.isCurrent ? "Safe to spend today" : "Spent this month"}
          </div>
          <div className="num mt-2 text-3xl font-semibold tracking-tight">
            {formatMoney(s.isCurrent ? f.safeToSpendToday : s.spent, cur)}
          </div>
          {s.isCurrent && f.remainingBudget <= 0 ? (
            <div className="mt-2">
              <StatusPill status="bad">Over budget by {formatMoney(-f.remainingBudget, cur, true)} · essentials only</StatusPill>
            </div>
          ) : (
            <p className="mt-1 text-[13px] text-ink-3">
              {s.isCurrent ? `${formatMoney(f.remainingBudget, cur)} left in budget` : `Budget ${formatMoney(settings.monthlyBudget, cur)}`}
            </p>
          )}
        </Card>

        <Card>
          <div className="flex items-center gap-2 text-[13px] font-medium text-ink-2">
            <TrendingUp size={15} aria-hidden /> Spent vs budget
          </div>
          <div className="num mt-2 text-3xl font-semibold tracking-tight">{formatMoney(s.spent, cur, true)}</div>
          <div className="mt-2.5">
            <ProgressBar value={s.spent} max={settings.monthlyBudget} status={s.spent > settings.monthlyBudget ? "bad" : "info"} />
          </div>
          <p className="num mt-1.5 text-[13px] text-ink-3">
            {Math.round((s.spent / Math.max(1, settings.monthlyBudget)) * 100)}% of {formatMoney(settings.monthlyBudget, cur, true)}
          </p>
        </Card>

        <Card>
          <div className="flex items-center gap-2 text-[13px] font-medium text-ink-2">
            <CalendarClock size={15} aria-hidden /> {s.isCurrent ? "Projected month-end" : "Income this month"}
          </div>
          <div className="num mt-2 text-3xl font-semibold tracking-tight">
            {formatMoney(s.isCurrent ? f.projected : s.income, cur, true)}
          </div>
          <div className="mt-2">
            {s.isCurrent ? (
              <StatusPill status={budgetStatus}>
                {budgetStatus === "bad"
                  ? `Over by ${formatMoney(f.projected - settings.monthlyBudget, cur, true)}`
                  : budgetStatus === "warn"
                    ? "Cutting it close"
                    : "On track"}
              </StatusPill>
            ) : (
              <StatusPill status={s.income >= s.spent ? "good" : "bad"}>
                {s.income >= s.spent ? `Saved ${formatMoney(s.income - s.spent, cur, true)}` : `Short ${formatMoney(s.spent - s.income, cur, true)}`}
              </StatusPill>
            )}
          </div>
        </Card>

        <Card>
          <div className="flex items-center gap-2 text-[13px] font-medium text-ink-2">
            <Gauge size={15} aria-hidden /> Money health score
          </div>
          <div className="mt-2 flex items-end gap-2">
            <span className="num text-3xl font-semibold tracking-tight">{score.score}</span>
            <span className="mb-1 text-sm text-ink-3">/ 100</span>
            <span className="mb-1 ml-auto">
              <StatusPill status={scoreStatus}>{scoreStatus === "good" ? "Healthy" : scoreStatus === "warn" ? "Needs care" : "At risk"}</StatusPill>
            </span>
          </div>
          <details className="mt-2 text-[13px] text-ink-3">
            <summary className="cursor-pointer select-none hover:text-ink-2">How it&apos;s scored</summary>
            <ul className="mt-2 space-y-1">
              {score.parts.map((p) => (
                <li key={p.label} className="flex justify-between gap-2">
                  <span>{p.label}</span>
                  <span className="num text-ink-2">
                    {p.points}/{p.max}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        {/* Spending pace chart */}
        <Card className="xl:col-span-3">
          <CardTitle sub={s.isCurrent ? "Cumulative spending, with the projection for the rest of the month" : "Cumulative spending through the month"}>
            Spending pace
          </CardTitle>
          <div className="mb-3 flex flex-wrap gap-4 text-xs text-ink-2">
            <LegendSwatch color="var(--series-1)" label="Spent so far" />
            {s.isCurrent && <LegendSwatch color="var(--series-1)" dashed label="Projected" />}
            <LegendSwatch color="var(--status-bad)" dashed label="Monthly budget" />
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid stroke="var(--grid)" vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={{ stroke: "var(--border)" }} tick={{ fill: "var(--text-3)", fontSize: 12 }} interval="preserveStartEnd" minTickGap={18} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--text-3)", fontSize: 12 }}
                  tickFormatter={(v: number) => formatMoney(v, cur, true)}
                  width={56}
                  domain={[0, (max: number) => Math.max(max, settings.monthlyBudget) * 1.08]}
                />
                <Tooltip
                  cursor={{ stroke: "var(--text-3)", strokeDasharray: "3 3" }}
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload as (typeof chartData)[number];
                    const rows = [];
                    if (p.actual != null) rows.push({ color: "var(--series-1)", label: "Spent so far", value: formatMoney(p.actual, cur) });
                    if (p.actual != null) rows.push({ label: "That day", value: formatMoney(p.spentToday, cur) });
                    if (p.projected != null && p.actual == null) rows.push({ color: "var(--series-1)", dashed: true, label: "Projected", value: formatMoney(p.projected, cur) });
                    rows.push({ color: "var(--status-bad)", dashed: true, label: "Budget", value: formatMoney(settings.monthlyBudget, cur) });
                    return <TooltipBox title={`${monthLabel(month).split(" ")[0]} ${label}`} rows={rows} />;
                  }}
                />
                <ReferenceLine y={settings.monthlyBudget} stroke="var(--status-bad)" strokeDasharray="5 4" strokeWidth={1.5} />
                <Line type="monotone" dataKey="actual" stroke="var(--series-1)" strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} connectNulls={false} isAnimationActive={false} />
                {s.isCurrent && (
                  <Line type="linear" dataKey="projected" stroke="var(--series-1)" strokeWidth={2} strokeDasharray="5 5" dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} isAnimationActive={false} />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Category breakdown */}
        <Card className="xl:col-span-2">
          <CardTitle sub="Where the money went">By category</CardTitle>
          {catData.length === 0 ? (
            <p className="text-sm text-ink-3">No spending recorded for this month yet.</p>
          ) : (
            <div className="flex flex-col items-center gap-4 sm:flex-row xl:flex-col 2xl:flex-row">
              <div className="relative h-[180px] w-[180px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={catData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={86} stroke="var(--surface)" strokeWidth={2} isAnimationActive={false}>
                      {catData.map((c) => (
                        <Cell key={c.id} fill={c.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const p = payload[0].payload as (typeof catData)[number];
                        return (
                          <TooltipBox
                            title={`${p.emoji} ${p.name}`}
                            rows={[
                              { color: p.color, label: "Spent", value: formatMoney(p.value, cur) },
                              { label: "Share", value: `${Math.round((p.value / s.spent) * 100)}%` },
                            ]}
                          />
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xs text-ink-3">Total</span>
                  <span className="num text-lg font-semibold">{formatMoney(s.spent, cur, true)}</span>
                </div>
              </div>
              <ul className="w-full space-y-1.5">
                {catData.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 text-[13px]">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: c.color }} aria-hidden />
                    <span className="text-ink-2">
                      {c.emoji} {c.name}
                    </span>
                    <span className="num ml-auto font-medium text-ink">{formatMoney(c.value, cur, true)}</span>
                    <span className="num w-9 text-right text-ink-3">{Math.round((c.value / s.spent) * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardTitle sub="Small purchases repeated 4+ times this month">
            <span className="inline-flex items-center gap-2">
              <Coffee size={16} aria-hidden /> Habit radar
            </span>
          </CardTitle>
          {habits.length === 0 ? (
            <p className="text-sm text-ink-3">No repeat habits spotted this month.</p>
          ) : (
            <ul className="divide-y divide-line">
              {habits.slice(0, 5).map((h) => (
                <li key={h.merchant} className="flex items-center gap-3 py-2.5">
                  <span className="text-lg" aria-hidden>
                    {categoryMeta(h.category).emoji}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{h.merchant}</div>
                    <div className="text-xs text-ink-3">
                      {h.count} times · avg {formatMoney(h.total / h.count, cur, true)}
                    </div>
                  </div>
                  <span className="num ml-auto text-sm font-semibold">{formatMoney(h.total, cur, true)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle
            sub={subs.length ? `${formatMoney(subsTotal, cur)} every month · ${formatMoney(subsTotal * 12, cur, true)} a year` : "Charges that repeat every month"}
          >
            <span className="inline-flex items-center gap-2">
              <Repeat size={16} aria-hidden /> Subscriptions & recurring
            </span>
          </CardTitle>
          {recurring.length === 0 ? (
            <p className="text-sm text-ink-3">Needs at least 2 months of data to detect recurring charges.</p>
          ) : (
            <ul className="divide-y divide-line">
              {recurring.slice(0, 6).map((r) => (
                <li key={r.merchant} className="flex items-center gap-3 py-2.5">
                  <span className="text-lg" aria-hidden>
                    {categoryMeta(r.category).emoji}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{r.merchant}</div>
                    <div className="text-xs text-ink-3">
                      {categoryMeta(r.category).label} · seen {r.occurrences}×
                    </div>
                  </div>
                  <span className="num ml-auto text-sm font-semibold">{formatMoney(r.amount, cur, true)}/mo</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <InsightsPanel aiReady={aiReady} month={month} goTo={goTo} />

      {!aiReady && (
        <p className="flex items-center gap-2 text-xs text-ink-3">
          <Sparkles size={13} aria-hidden /> All numbers above are computed locally in your browser.
        </p>
      )}
    </div>
  );
}

function LegendSwatch({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="18" height="4" aria-hidden>
        <line x1="0" y1="2" x2="18" y2="2" stroke={color} strokeWidth="2" strokeDasharray={dashed ? "4 3" : undefined} />
      </svg>
      {label}
    </span>
  );
}
