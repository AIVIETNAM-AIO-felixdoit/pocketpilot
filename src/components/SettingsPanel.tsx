"use client";

import { useState } from "react";
import { Database, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { Button, Card, CardTitle, Field, inputCls } from "./ui";

export function SettingsPanel() {
  const { state, updateSettings, loadDemo, startFresh } = useStore();
  const s = state.settings;
  const [confirm, setConfirm] = useState(false);

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-ink-3">Tune your budget so the forecasts fit your life.</p>
      </div>

      <Card>
        <CardTitle>Your budget</CardTitle>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Your name">
            <input value={s.name} onChange={(e) => updateSettings({ name: e.target.value })} placeholder="Optional" className={inputCls} />
          </Field>
          <Field label="Currency" hint="Switching converts all amounts at 1 USD ≈ 25,000₫.">
            <select value={s.currency} onChange={(e) => updateSettings({ currency: e.target.value as "VND" | "USD" })} className={inputCls}>
              <option value="VND">Vietnamese đồng (₫)</option>
              <option value="USD">US dollar ($)</option>
            </select>
          </Field>
          <Field label="Monthly spending budget">
            <input
              value={s.monthlyBudget}
              onChange={(e) => updateSettings({ monthlyBudget: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })}
              inputMode="decimal"
              className={`${inputCls} num`}
            />
          </Field>
          <Field label="Expected monthly income" hint="Allowance + part-time + scholarships">
            <input
              value={s.monthlyIncome}
              onChange={(e) => updateSettings({ monthlyIncome: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })}
              inputMode="decimal"
              className={`${inputCls} num`}
            />
          </Field>
        </div>
      </Card>

      <Card>
        <CardTitle sub="Your data never leaves this browser except the summary sent to the AI when you ask for it.">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck size={16} className="text-good" aria-hidden /> Privacy & data
          </span>
        </CardTitle>
        <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-ink-2">
          <li>No account, no bank login, no database. Everything is stored in your browser (localStorage).</li>
          <li>The AI only sees what you paste or upload, plus a summarized snapshot when you use the report or coach.</li>
          <li>The API key stays on the server and is never exposed to the browser.</li>
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" onClick={loadDemo}>
            <Database size={15} /> Load demo data
          </Button>
          {confirm ? (
            <>
              <Button
                variant="danger"
                onClick={() => {
                  startFresh();
                  setConfirm(false);
                }}
              >
                <Trash2 size={15} /> Yes, delete everything
              </Button>
              <Button variant="ghost" onClick={() => setConfirm(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="ghost" onClick={() => setConfirm(true)}>
              <RotateCcw size={15} /> Start fresh (clear all data)
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
