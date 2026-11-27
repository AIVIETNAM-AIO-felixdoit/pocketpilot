"use client";

import { useMemo, useState } from "react";
import { Download, Search, Sparkles, Trash2 } from "lucide-react";
import { CATEGORIES, categoryMeta } from "@/lib/categories";
import { formatMoney, prettyDate } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { CategoryId } from "@/lib/types";
import { Button, Card, Empty, inputCls } from "./ui";

export function Transactions() {
  const { state, updateTransaction, deleteTransaction } = useStore();
  const cur = state.settings.currency;
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<CategoryId | "all">("all");
  const [limit, setLimit] = useState(60);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return state.transactions.filter(
      (t) => (cat === "all" || t.category === cat) && (!needle || t.merchant.toLowerCase().includes(needle) || t.note?.toLowerCase().includes(needle)),
    );
  }, [state.transactions, q, cat]);

  const total = filtered.reduce((a, t) => a + (t.type === "expense" ? t.amount : 0), 0);

  // Group by date for a bank-app style list
  const groups = useMemo(() => {
    const m = new Map<string, typeof filtered>();
    for (const t of filtered.slice(0, limit)) m.set(t.date, [...(m.get(t.date) ?? []), t]);
    return [...m.entries()];
  }, [filtered, limit]);

  function exportCsv() {
    const rows = [["date", "type", "amount", "category", "merchant", "note", "source"]];
    for (const t of state.transactions) rows.push([t.date, t.type, String(t.amount), t.category, t.merchant, t.note ?? "", t.source]);
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "pocketpilot-transactions.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Transactions</h1>
          <p className="text-sm text-ink-3">
            {filtered.length} shown · {formatMoney(total, cur)} spent
          </p>
        </div>
        <Button variant="ghost" onClick={exportCsv}>
          <Download size={15} /> Export CSV
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search merchant or note" className={`${inputCls} pl-9`} />
        </div>
        <select value={cat} onChange={(e) => setCat(e.target.value as CategoryId | "all")} className={`${inputCls} sm:w-56`} aria-label="Filter by category">
          <option value="all">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.emoji} {c.label}
            </option>
          ))}
        </select>
      </div>

      <Card className="!p-0">
        {groups.length === 0 ? (
          <div className="p-5">
            <Empty title="No transactions match">Try a different search or category.</Empty>
          </div>
        ) : (
          groups.map(([date, list]) => (
            <div key={date}>
              <div className="sticky top-0 z-[1] border-b border-line bg-surface-2/90 px-5 py-1.5 text-xs font-medium text-ink-3 backdrop-blur">
                {prettyDate(date)}
              </div>
              <ul className="divide-y divide-line">
                {list.map((t) => {
                  const meta = categoryMeta(t.category);
                  return (
                    <li key={t.id} className="group flex items-center gap-3 px-5 py-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-lg" aria-hidden>
                        {meta.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 truncate text-sm font-medium">
                          {t.merchant}
                          {(t.source === "ai-text" || t.source === "ai-receipt") && (
                            <Sparkles size={12} className="shrink-0 text-accent" aria-label="Added by AI" />
                          )}
                        </div>
                        <select
                          value={t.category}
                          onChange={(e) => {
                            const c = e.target.value as CategoryId;
                            updateTransaction(t.id, { category: c, type: c === "income" ? "income" : "expense" });
                          }}
                          className="-ml-1 rounded bg-transparent px-1 text-xs text-ink-3 hover:bg-surface-2"
                          aria-label="Category"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <span className={`num text-sm font-semibold ${t.type === "income" ? "text-good" : ""}`}>
                        {t.type === "income" ? "+" : "−"}
                        {formatMoney(t.amount, cur)}
                      </span>
                      <button
                        onClick={() => deleteTransaction(t.id)}
                        className="rounded-lg p-1.5 text-ink-3 opacity-0 transition hover:bg-bad-soft hover:text-bad focus:opacity-100 group-hover:opacity-100"
                        aria-label={`Delete ${t.merchant}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </Card>
      {filtered.length > limit && (
        <div className="text-center">
          <Button variant="soft" onClick={() => setLimit((l) => l + 100)}>
            Show more ({filtered.length - limit} left)
          </Button>
        </div>
      )}
    </div>
  );
}
