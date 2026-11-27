"use client";

import type { ReactNode } from "react";

export function TooltipBox({ title, rows }: { title?: ReactNode; rows: { color?: string; label: ReactNode; value: ReactNode; dashed?: boolean }[] }) {
  return (
    <div className="min-w-[160px] rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      {title && <div className="mb-1.5 font-medium text-ink">{title}</div>}
      <div className="space-y-1">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-ink-2">
              {r.color && (
                <span
                  className="inline-block h-0.5 w-3"
                  style={{ background: r.dashed ? `repeating-linear-gradient(90deg, ${r.color} 0 3px, transparent 3px 5px)` : r.color, height: 2 }}
                />
              )}
              {r.label}
            </span>
            <span className="num font-medium text-ink">{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
