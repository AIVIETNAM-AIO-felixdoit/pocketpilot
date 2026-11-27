"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { buildDemoState } from "./sample";
import type { AppState, Goal, Settings, Transaction } from "./types";

const KEY = "pocketpilot:v1";
const DEMO_FLAG = "pocketpilot:isDemo";
const USD_RATE = 25_000;

interface Store {
  state: AppState;
  ready: boolean;
  isDemo: boolean;
  addTransactions: (txs: Transaction[]) => void;
  updateTransaction: (id: string, patch: Partial<Transaction>) => void;
  deleteTransaction: (id: string) => void;
  upsertGoal: (goal: Goal) => void;
  deleteGoal: (id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  loadDemo: () => void;
  startFresh: () => void;
}

const Ctx = createContext<Store | null>(null);

const EMPTY: AppState = {
  transactions: [],
  goals: [],
  settings: { currency: "VND", monthlyBudget: 6_000_000, monthlyIncome: 7_000_000, name: "" },
};

function loadInitial(): { state: AppState; isDemo: boolean } {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { state: JSON.parse(raw), isDemo: localStorage.getItem(DEMO_FLAG) === "1" };
  } catch {
    /* corrupted storage - fall through to demo */
  }
  return { state: buildDemoState(), isDemo: true };
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  // Everything lives in the browser - no account, no server-side storage of financial data.
  // (This provider is rendered client-only, so reading localStorage during init is safe.)
  const [initial] = useState(loadInitial);
  const [state, setState] = useState<AppState>(initial.state);
  const [isDemo, setIsDemo] = useState(initial.isDemo);
  const ready = true;

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(state));
    localStorage.setItem(DEMO_FLAG, isDemo ? "1" : "0");
  }, [state, isDemo]);

  const addTransactions = useCallback((txs: Transaction[]) => {
    setState((s) => ({ ...s, transactions: [...txs, ...s.transactions].sort((a, b) => b.date.localeCompare(a.date)) }));
  }, []);

  const updateTransaction = useCallback((id: string, patch: Partial<Transaction>) => {
    setState((s) => ({ ...s, transactions: s.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
  }, []);

  const deleteTransaction = useCallback((id: string) => {
    setState((s) => ({ ...s, transactions: s.transactions.filter((t) => t.id !== id) }));
  }, []);

  const upsertGoal = useCallback((goal: Goal) => {
    setState((s) => {
      const exists = s.goals.some((g) => g.id === goal.id);
      return { ...s, goals: exists ? s.goals.map((g) => (g.id === goal.id ? goal : g)) : [...s.goals, goal] };
    });
  }, []);

  const deleteGoal = useCallback((id: string) => {
    setState((s) => ({ ...s, goals: s.goals.filter((g) => g.id !== id) }));
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setState((s) => {
      // Switching currency converts stored amounts so numbers stay meaningful.
      if (patch.currency && patch.currency !== s.settings.currency) {
        const f = patch.currency === "USD" ? 1 / USD_RATE : USD_RATE;
        const conv = (n: number) => (patch.currency === "USD" ? Math.round(n * f * 100) / 100 : Math.round(n * f));
        return {
          transactions: s.transactions.map((t) => ({ ...t, amount: conv(t.amount) })),
          goals: s.goals.map((g) => ({ ...g, target: conv(g.target), saved: conv(g.saved) })),
          settings: {
            ...s.settings,
            ...patch,
            monthlyBudget: conv(s.settings.monthlyBudget),
            monthlyIncome: conv(s.settings.monthlyIncome),
          },
        };
      }
      return { ...s, settings: { ...s.settings, ...patch } };
    });
  }, []);

  const loadDemo = useCallback(() => {
    setState(buildDemoState());
    setIsDemo(true);
  }, []);

  const startFresh = useCallback(() => {
    setState((s) => {
      const usd = s.settings.currency === "USD";
      return {
        ...EMPTY,
        settings: usd ? { currency: "USD", monthlyBudget: 250, monthlyIncome: 300, name: s.settings.name } : { ...EMPTY.settings, name: s.settings.name },
      };
    });
    setIsDemo(false);
  }, []);

  const value = useMemo(
    () => ({ state, ready, isDemo, addTransactions, updateTransaction, deleteTransaction, upsertGoal, deleteGoal, updateSettings, loadDemo, startFresh }),
    [state, ready, isDemo, addTransactions, updateTransaction, deleteTransaction, upsertGoal, deleteGoal, updateSettings, loadDemo, startFresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
}

/** Formatter bound to the user's currency. */
export function useMoney() {
  const { state } = useStore();
  return state.settings.currency;
}
