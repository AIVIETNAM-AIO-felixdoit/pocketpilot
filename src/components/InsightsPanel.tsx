"use client";

import { useState } from "react";
import { AlertTriangle, Droplets, Lightbulb, MessageCircle, RefreshCw, Sparkles, Trophy } from "lucide-react";
import { buildSnapshot } from "@/lib/snapshot";
import { formatMoney } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Insight, InsightReport } from "@/lib/types";
import { Button, Card, CardTitle, Spinner } from "./ui";

const KIND: Record<Insight["kind"], { icon: typeof Droplets; label: string; cls: string }> = {
  leak: { icon: Droplets, label: "Money leak", cls: "bg-warn-soft text-warn" },
  warning: { icon: AlertTriangle, label: "Heads up", cls: "bg-bad-soft text-bad" },
  win: { icon: Trophy, label: "Win", cls: "bg-good-soft text-good" },
  tip: { icon: Lightbulb, label: "Next step", cls: "bg-accent-soft text-accent" },
};

export function InsightsPanel({ aiReady, month, goTo }: { aiReady: boolean; month: string; goTo: (tab: string) => void }) {
  const { state } = useStore();
  const cur = state.settings.currency;
  const [report, setReport] = useState<InsightReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/insights", { method: "POST", body: buildSnapshot(state, month) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setReport(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  const totalSaving = report?.insights.reduce((a, i) => a + (i.monthlySaving || 0), 0) ?? 0;

  return (
    <Card className="overflow-hidden">
      <CardTitle
        sub="AI reads a privacy-friendly summary of your month and finds where your money is leaking"
        action={
          report ? (
            <Button variant="ghost" onClick={generate} disabled={loading}>
              {loading ? <Spinner size={14} /> : <RefreshCw size={14} />} Regenerate
            </Button>
          ) : null
        }
      >
        <span className="inline-flex items-center gap-2">
          <Sparkles size={16} className="text-accent" aria-hidden /> AI monthly report
        </span>
      </CardTitle>

      {!report && (
        <div className="flex flex-col items-start gap-3 rounded-xl bg-surface-2 p-5 sm:flex-row sm:items-center">
          <p className="text-sm text-ink-2">
            {aiReady
              ? "Get a personal read on this month: leaks, risks, wins and the one thing to do this week."
              : "The AI report needs an API key on the server. Everything else works offline."}
          </p>
          <Button onClick={generate} disabled={!aiReady || loading} className="shrink-0 sm:ml-auto">
            {loading ? <Spinner size={14} /> : <Sparkles size={15} />} {loading ? "Analyzing your month…" : "Generate report"}
          </Button>
        </div>
      )}

      {error && <p className="mt-3 rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}

      {report && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl bg-accent-soft p-4 sm:flex-row sm:items-center">
            <p className="text-[15px] font-medium text-ink">{report.headline}</p>
            {totalSaving > 0 && (
              <div className="shrink-0 text-left sm:ml-auto sm:text-right">
                <div className="text-xs text-ink-2">Potential savings</div>
                <div className="num text-lg font-semibold text-good">+{formatMoney(totalSaving, cur)}/mo</div>
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {report.insights.map((ins, i) => {
              const k = KIND[ins.kind] ?? KIND.tip;
              const Icon = k.icon;
              return (
                <div key={i} className="rounded-xl border border-line p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${k.cls}`}>
                      <Icon size={12} aria-hidden /> {k.label}
                    </span>
                    {ins.monthlySaving > 0 && (
                      <span className="num ml-auto text-xs font-medium text-good">+{formatMoney(ins.monthlySaving, cur, true)}/mo</span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold">{ins.title}</h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{ins.detail}</p>
                </div>
              );
            })}
          </div>
          <Button variant="soft" onClick={() => goTo("coach")}>
            <MessageCircle size={15} /> Ask the coach about this
          </Button>
        </div>
      )}
    </Card>
  );
}
