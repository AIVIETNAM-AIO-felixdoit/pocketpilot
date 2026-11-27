"use client";

import { useMemo, useState } from "react";
import { Plus, Target, Trash2, PiggyBank } from "lucide-react";
import { averageByCategory } from "@/lib/analytics";
import { formatMoney, uid } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Goal } from "@/lib/types";
import { Button, Card, CardTitle, Empty, Field, inputCls, ProgressBar, StatusPill } from "./ui";

export function Goals() {
  const { state, upsertGoal, deleteGoal } = useStore();
  const cur = state.settings.currency;
  const avg = useMemo(() => averageByCategory(state.transactions), [state.transactions]);
  const avgSpend = Object.values(avg).reduce((a, b) => a + (b ?? 0), 0);
  const monthlyNet = state.settings.monthlyIncome - avgSpend;
  const perGoal = state.goals.length ? Math.max(0, monthlyNet) / state.goals.length : 0;

  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [deadline, setDeadline] = useState("");

  function add(e: React.FormEvent) {
    e.preventDefault();
    const t = Number(target.replace(/[^\d.]/g, ""));
    if (!name.trim() || !t) return;
    upsertGoal({ id: uid(), name: name.trim(), target: t, saved: 0, deadline: deadline || undefined });
    setName("");
    setTarget("");
    setDeadline("");
  }

  const quick = cur === "VND" ? [50_000, 100_000, 500_000] : [5, 10, 25];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Savings goals</h1>
        <p className="text-sm text-ink-3">
          At your current pace you free up{" "}
          <span className={`num font-medium ${monthlyNet > 0 ? "text-good" : "text-bad"}`}>{formatMoney(monthlyNet, cur)}</span> a month
          {state.goals.length > 1 ? `, split across ${state.goals.length} goals` : ""}.
        </p>
      </div>

      {state.goals.length === 0 ? (
        <Card>
          <Empty title="No goals yet">A laptop, a trip home for Tết, an emergency fund - add one below.</Empty>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {state.goals.map((g) => (
            <GoalCard key={g.id} goal={g} perMonth={perGoal} quick={quick} onChange={upsertGoal} onDelete={() => deleteGoal(g.id)} />
          ))}
        </div>
      )}

      <Card>
        <CardTitle>New goal</CardTitle>
        <form onSubmit={add} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <Field label="Goal">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Trip home for Tết" className={inputCls} />
            </Field>
          </div>
          <Field label="Target amount">
            <input value={target} onChange={(e) => setTarget(e.target.value)} inputMode="decimal" placeholder={cur === "VND" ? "3000000" : "150"} className={inputCls} />
          </Field>
          <Field label="Deadline (optional)">
            <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={inputCls} />
          </Field>
          <div className="sm:col-span-4">
            <Button type="submit" disabled={!name.trim() || !target}>
              <Plus size={15} /> Add goal
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

function GoalCard({ goal, perMonth, quick, onChange, onDelete }: { goal: Goal; perMonth: number; quick: number[]; onChange: (g: Goal) => void; onDelete: () => void }) {
  const { state } = useStore();
  const cur = state.settings.currency;
  const left = Math.max(0, goal.target - goal.saved);
  const months = left === 0 ? 0 : perMonth > 0 ? Math.ceil(left / perMonth) : Infinity;
  const etaDate = Number.isFinite(months) ? new Date(new Date().getFullYear(), new Date().getMonth() + months, 1) : null;

  let status: { s: "good" | "warn" | "bad"; label: string } | null = null;
  if (left === 0) status = { s: "good", label: "Reached!" };
  else if (goal.deadline && etaDate) {
    const dl = new Date(goal.deadline);
    status = etaDate <= dl ? { s: "good", label: "On track for deadline" } : { s: "warn", label: "Behind deadline" };
    if (goal.deadline) {
      const monthsToDl = Math.max(1, (dl.getFullYear() - new Date().getFullYear()) * 12 + dl.getMonth() - new Date().getMonth());
      if (etaDate > dl) status.label = `Needs ${formatMoney(left / monthsToDl, cur, true)}/mo to make it`;
    }
  } else if (!etaDate) status = { s: "bad", label: "No room to save yet" };

  return (
    <Card>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <Target size={18} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">{goal.name}</h3>
          <p className="num text-sm text-ink-3">
            {formatMoney(goal.saved, cur)} of {formatMoney(goal.target, cur)}
          </p>
        </div>
        <button onClick={onDelete} className="rounded-lg p-1.5 text-ink-3 hover:bg-bad-soft hover:text-bad" aria-label={`Delete ${goal.name}`}>
          <Trash2 size={15} />
        </button>
      </div>
      <div className="mt-4">
        <ProgressBar value={goal.saved} max={goal.target} status={left === 0 ? "good" : "info"} />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
          <span className="num">{Math.round((goal.saved / goal.target) * 100)}% saved</span>
          <span>
            {left === 0
              ? "🎉 Done"
              : etaDate
                ? `ETA ${etaDate.toLocaleDateString("en-US", { month: "short", year: "numeric" })} (${months} mo)`
                : "ETA unknown"}
          </span>
        </div>
      </div>
      {status && (
        <div className="mt-3">
          <StatusPill status={status.s}>{status.label}</StatusPill>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <PiggyBank size={15} className="text-ink-3" aria-hidden />
        <span className="text-xs text-ink-3">Put aside:</span>
        {quick.map((q) => (
          <button
            key={q}
            onClick={() => onChange({ ...goal, saved: Math.min(goal.target, goal.saved + q) })}
            className="num rounded-full border border-line px-2.5 py-0.5 text-xs text-ink-2 hover:border-accent hover:text-accent"
          >
            +{formatMoney(q, cur, true)}
          </button>
        ))}
      </div>
    </Card>
  );
}
