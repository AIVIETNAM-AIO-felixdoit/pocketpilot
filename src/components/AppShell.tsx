"use client";

import { useEffect, useState } from "react";
import { BarChart3, MessageCircle, Moon, Plus, Receipt, Settings, SlidersHorizontal, Sun, Target, Sparkles, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { Dashboard } from "./Dashboard";
import { AddTransactions } from "./AddTransactions";
import { Transactions } from "./Transactions";
import { WhatIf } from "./WhatIf";
import { Goals } from "./Goals";
import { Coach } from "./Coach";
import { SettingsPanel } from "./SettingsPanel";
import { Spinner } from "./ui";

const TABS = [
  { id: "dashboard", label: "Dashboard", icon: BarChart3 },
  { id: "add", label: "Add", icon: Plus },
  { id: "transactions", label: "Transactions", icon: Receipt },
  { id: "whatif", label: "What-if", icon: SlidersHorizontal },
  { id: "goals", label: "Goals", icon: Target },
  { id: "coach", label: "AI Coach", icon: MessageCircle },
  { id: "settings", label: "Settings", icon: Settings },
] as const;
type TabId = (typeof TABS)[number]["id"];

function tabFromHash(): TabId | null {
  const h = window.location.hash.slice(1);
  return TABS.some((t) => t.id === h) ? (h as TabId) : null;
}

export function AppShell() {
  const { ready, isDemo, startFresh } = useStore();
  const [tab, setTab] = useState<TabId>(() => tabFromHash() ?? "dashboard");
  const [ai, setAi] = useState<{ ai: boolean; model: string | null } | null>(null);
  // Theme was already applied before paint by the inline script in layout.tsx.
  const [theme, setTheme] = useState<"light" | "dark">(() => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"));
  const [bannerHidden, setBannerHidden] = useState(false);

  // Hash routing so demo videos / judges can deep-link (e.g. /#coach).
  useEffect(() => {
    const fromHash = () => {
      const h = tabFromHash();
      if (h) setTab(h);
    };
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then(setAi)
      .catch(() => setAi({ ai: false, model: null }));
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const go = (id: string) => {
    history.replaceState(null, "", `#${id}`);
    setTab(id as TabId);
    window.scrollTo({ top: 0 });
  };

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("pocketpilot:theme", next);
  };

  const aiReady = Boolean(ai?.ai);

  return (
    <div className="flex min-h-dvh">
      {/* Sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface px-3 py-5 lg:flex">
        <Brand />
        <nav className="mt-6 space-y-0.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => go(t.id)}
              aria-current={tab === t.id ? "page" : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                tab === t.id ? "bg-accent-soft text-accent" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
              }`}
            >
              <t.icon size={17} aria-hidden /> {t.label}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-3 px-1">
          <AiBadge ai={ai} />
          <button onClick={toggleTheme} className="flex items-center gap-2 text-xs text-ink-3 hover:text-ink" aria-label="Toggle theme">
            {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />} {theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (mobile) */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-surface/90 px-4 py-3 backdrop-blur lg:hidden">
          <Brand />
          <div className="flex items-center gap-3">
            <AiBadge ai={ai} compact />
            <button onClick={toggleTheme} className="text-ink-3" aria-label="Toggle theme">
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </header>

        {isDemo && !bannerHidden && ready && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-accent-soft px-4 py-2 text-[13px] text-ink-2 lg:px-8">
            <Sparkles size={14} className="text-accent" aria-hidden />
            <span>
              You&apos;re exploring <strong className="text-ink">demo data</strong> for Minh, a student in Ho Chi Minh City.
            </span>
            <button onClick={startFresh} className="font-medium text-accent hover:underline">
              Start with my own data
            </button>
            <button onClick={() => setBannerHidden(true)} className="ml-auto text-ink-3 hover:text-ink" aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-24 pt-6 lg:px-8 lg:pb-10">
          {!ready ? (
            <div className="flex h-64 items-center justify-center text-ink-3">
              <Spinner size={22} />
            </div>
          ) : (
            <>
              {tab === "dashboard" && <Dashboard aiReady={aiReady} goTo={go} />}
              {tab === "add" && <AddTransactions aiReady={aiReady} onDone={() => go("dashboard")} />}
              {tab === "transactions" && <Transactions />}
              {tab === "whatif" && <WhatIf />}
              {tab === "goals" && <Goals />}
              {tab === "coach" && <Coach aiReady={aiReady} />}
              {tab === "settings" && <SettingsPanel />}
            </>
          )}
        </main>

        {/* Bottom nav (mobile) */}
        <nav className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-line bg-surface/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          {TABS.filter((t) => t.id !== "settings" && t.id !== "transactions").map((t) => (
            <button
              key={t.id}
              onClick={() => go(t.id)}
              aria-current={tab === t.id ? "page" : undefined}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${tab === t.id ? "text-accent" : "text-ink-3"}`}
            >
              <t.icon size={19} aria-hidden />
              {t.label}
            </button>
          ))}
          <button onClick={() => go("settings")} className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${tab === "settings" || tab === "transactions" ? "text-accent" : "text-ink-3"}`}>
            <Settings size={19} aria-hidden />
            More
          </button>
        </nav>
      </div>
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-accent-ink">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 17l6-6 4 4 8-8" />
          <path d="M15 7h6v6" />
        </svg>
      </span>
      <div className="leading-tight">
        <div className="text-[15px] font-semibold tracking-tight">PocketPilot</div>
        <div className="text-[11px] text-ink-3">AI money copilot for students</div>
      </div>
    </div>
  );
}

function AiBadge({ ai, compact }: { ai: { ai: boolean; model: string | null } | null; compact?: boolean }) {
  if (!ai) return null;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${ai.ai ? "bg-good-soft text-good" : "bg-surface-2 text-ink-3"}`}
      title={ai.model ? `Model: ${ai.model}` : "Offline mode"}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${ai.ai ? "bg-good" : "bg-ink-3"}`} aria-hidden />
      {ai.ai ? (compact ? "AI on" : "AI connected") : compact ? "Offline" : "Offline mode (no AI key)"}
    </span>
  );
}
