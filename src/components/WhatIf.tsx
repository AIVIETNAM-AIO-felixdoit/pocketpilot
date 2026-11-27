"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { RotateCcw, Rocket, AlertTriangle } from "lucide-react";
import { averageByCategory, simulateWhatIf } from "@/lib/analytics";
import { EXPENSE_CATEGORIES } from "@/lib/categories";
import { formatMoney } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { CategoryId } from "@/lib/types";
import { Button, Card, CardTitle, Empty } from "./ui";
import { TooltipBox } from "./ChartTooltip";

const PRESETS: { label: string; cuts: Partial<Record<CategoryId, number>> }[] = [
  { label: "🧋 Half the milk tea", cuts: { food: 15 } },
  { label: "🛵 Walk / bus more", cuts: { transport: 40 } },
  { label: "🛍️ No-spend month", cuts: { shopping: 80, entertainment: 50 } },
  { label: "🔁 Share subscriptions", cuts: { subscriptions: 50 } },
];

export function WhatIf() {
  const { state } = useStore();
  const cur = state.settings.currency;
  const avg = useMemo(() => averageByCategory(state.transactions), [state.transactions]);
  const [cuts, setCuts] = useState<Partial<Record<CategoryId, number>>>({ food: 15, shopping: 30 });
  const [months, setMonths] = useState(12);
  const [goalId, setGoalId] = useState(state.goals[0]?.id ?? "");
  const goal = state.goals.find((g) => g.id === goalId);

  const cats = EXPENSE_CATEGORIES.filter((c) => (avg[c.id] ?? 0) > 0).sort((a, b) => (avg[b.id] ?? 0) - (avg[a.id] ?? 0));
  const baselineSpend = Object.values(avg).reduce((a, b) => a + (b ?? 0), 0);
  const income = state.settings.monthlyIncome;
  const result = useMemo(
    () => simulateWhatIf(avg, cuts, income, months, goal?.saved ?? 0),
    [avg, cuts, income, months, goal?.saved],
  );
  const baselineNet = income - baselineSpend;

  const eta = (perMonth: number) => {
    if (!goal) return null;
    const left = goal.target - goal.saved;
    if (left <= 0) return 0;
    if (perMonth <= 0) return Infinity;
    return Math.ceil(left / perMonth);
  };
  const etaBase = eta(Math.max(0, baselineNet));
  const etaCuts = eta(Math.max(0, baselineNet + result.monthlySaving));

  if (!cats.length) {
    return (
      <Card>
        <Empty title="Add some transactions first">The simulator uses your average monthly spending per category.</Empty>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">What-if simulator</h1>
        <p className="text-sm text-ink-3">Drag the sliders to see how small changes compound - and when you&apos;d hit your goal.</p>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardTitle
            sub={`Based on your average month: ${formatMoney(baselineSpend, cur)} spent`}
            action={
              <Button variant="ghost" onClick={() => setCuts({})}>
                <RotateCcw size={14} /> Reset
              </Button>
            }
          >
            Trim your spending
          </CardTitle>
          <div className="mb-4 flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => setCuts((c) => ({ ...c, ...p.cuts }))}
                className="rounded-full border border-line px-3 py-1 text-xs text-ink-2 transition hover:border-accent hover:text-accent"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="space-y-4">
            {cats.map((c) => {
              const pct = cuts[c.id] ?? 0;
              const a = avg[c.id] ?? 0;
              return (
                <div key={c.id}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: c.colorVar }} aria-hidden />
                      {c.emoji} {c.label}
                      <span className="num text-xs text-ink-3">{formatMoney(a, cur, true)}/mo</span>
                    </span>
                    <span className="num text-xs font-medium">
                      {pct > 0 ? (
                        <>
                          −{pct}% · <span className="text-good">+{formatMoney((a * pct) / 100, cur, true)}</span>
                        </>
                      ) : (
                        <span className="text-ink-3">no change</span>
                      )}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={c.id === "housing" ? 30 : 100}
                    step={5}
                    value={pct}
                    onChange={(e) => setCuts((x) => ({ ...x, [c.id]: Number(e.target.value) }))}
                    className="w-full"
                    aria-label={`Cut ${c.label} by percent`}
                  />
                </div>
              );
            })}
          </div>
        </Card>

        <div className="space-y-5 xl:col-span-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <div className="text-[13px] font-medium text-ink-2">Extra saved / month</div>
              <div className="num mt-1 text-2xl font-semibold text-good">+{formatMoney(result.monthlySaving, cur, true)}</div>
            </Card>
            <Card>
              <div className="text-[13px] font-medium text-ink-2">In {months} months</div>
              <div className="num mt-1 text-2xl font-semibold">+{formatMoney(result.monthlySaving * months, cur, true)}</div>
            </Card>
            <Card>
              <div className="text-[13px] font-medium text-ink-2">Goal reached</div>
              <div className="num mt-1 text-2xl font-semibold">
                {etaCuts == null ? "—" : etaCuts === Infinity ? "Never" : etaCuts === 0 ? "Done 🎉" : `${etaCuts} mo`}
              </div>
              {etaBase != null && etaCuts != null && etaBase !== etaCuts && Number.isFinite(etaCuts) && (
                <div className="text-xs text-good">
                  {Number.isFinite(etaBase) ? `${etaBase - etaCuts} months sooner` : "instead of never"}
                </div>
              )}
            </Card>
          </div>

          <Card>
            <CardTitle
              sub={goal ? `Savings toward “${goal.name}”, if everything you save goes to this goal` : "Cumulative savings"}
              action={
                <div className="flex gap-2">
                  {state.goals.length > 0 && (
                    <select value={goalId} onChange={(e) => setGoalId(e.target.value)} className="max-w-[180px] rounded-lg border border-line bg-surface px-2 py-1 text-xs" aria-label="Goal">
                      {state.goals.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <select value={months} onChange={(e) => setMonths(Number(e.target.value))} className="rounded-lg border border-line bg-surface px-2 py-1 text-xs" aria-label="Horizon">
                    {[6, 12, 24].map((m) => (
                      <option key={m} value={m}>
                        {m} months
                      </option>
                    ))}
                  </select>
                </div>
              }
            >
              Your savings path
            </CardTitle>
            <div className="mb-3 flex flex-wrap gap-4 text-xs text-ink-2">
              <Swatch color="var(--series-other)" label="Keep current habits" dashed />
              <Swatch color="var(--series-3)" label="With your changes" />
              {goal && <Swatch color="var(--series-7)" label="Goal" dashed />}
            </div>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={result.horizon} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid stroke="var(--grid)" vertical={false} />
                  <XAxis dataKey="month" tickLine={false} axisLine={{ stroke: "var(--border)" }} tick={{ fill: "var(--text-3)", fontSize: 12 }} tickFormatter={(m: number) => (m === 0 ? "Now" : `+${m}m`)} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--text-3)", fontSize: 12 }} tickFormatter={(v: number) => formatMoney(v, cur, true)} width={56} />
                  <Tooltip
                    cursor={{ stroke: "var(--text-3)", strokeDasharray: "3 3" }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const p = payload[0].payload as (typeof result.horizon)[number];
                      return (
                        <TooltipBox
                          title={label === 0 ? "Today" : `In ${label} month${label === 1 ? "" : "s"}`}
                          rows={[
                            { color: "var(--series-3)", label: "With changes", value: formatMoney(p.withCuts, cur) },
                            { color: "var(--series-other)", dashed: true, label: "Current habits", value: formatMoney(p.baseline, cur) },
                            { label: "Difference", value: `+${formatMoney(p.withCuts - p.baseline, cur)}` },
                          ]}
                        />
                      );
                    }}
                  />
                  {goal && <ReferenceLine y={goal.target} stroke="var(--series-7)" strokeDasharray="5 4" strokeWidth={1.5} />}
                  <Line type="linear" dataKey="baseline" stroke="var(--series-other)" strokeWidth={2} strokeDasharray="5 5" dot={false} isAnimationActive={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} />
                  <Line type="linear" dataKey="withCuts" stroke="var(--series-3)" strokeWidth={2} dot={false} isAnimationActive={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {baselineNet <= 0 ? (
            <div className="flex items-start gap-3 rounded-xl bg-warn-soft p-4 text-sm text-warn">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden />
              <p>
                On average you spend {formatMoney(-baselineNet, cur)} more than your expected income of {formatMoney(income, cur)} a month, so
                nothing is left to save yet. Trimming {formatMoney(-baselineNet, cur)} gets you to break-even.
              </p>
            </div>
          ) : (
            result.monthlySaving > 0 && (
              <div className="flex items-start gap-3 rounded-xl bg-good-soft p-4 text-sm text-good">
                <Rocket size={18} className="mt-0.5 shrink-0" aria-hidden />
                <p>
                  These changes free up <strong>{formatMoney(result.monthlySaving, cur)}</strong> a month, or{" "}
                  <strong>{formatMoney(result.monthlySaving * 12, cur)}</strong> a year
                  {goal && etaCuts != null && Number.isFinite(etaCuts) && etaCuts > 0 ? `, reaching “${goal.name}” in ${etaCuts} months` : ""}.
                </p>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

function Swatch({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="18" height="4" aria-hidden>
        <line x1="0" y1="2" x2="18" y2="2" stroke={color} strokeWidth="2" strokeDasharray={dashed ? "4 3" : undefined} />
      </svg>
      {label}
    </span>
  );
}
