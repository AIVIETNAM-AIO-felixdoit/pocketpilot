export type TxType = "expense" | "income";

export type CategoryId =
  | "food"
  | "transport"
  | "housing"
  | "education"
  | "shopping"
  | "entertainment"
  | "subscriptions"
  | "health"
  | "other"
  | "income";

export interface Transaction {
  id: string;
  /** ISO date, YYYY-MM-DD */
  date: string;
  /** Always positive. Direction comes from `type`. */
  amount: number;
  type: TxType;
  category: CategoryId;
  merchant: string;
  note?: string;
  source: "demo" | "manual" | "ai-text" | "ai-receipt" | "offline-parser";
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  /** ISO date, optional deadline */
  deadline?: string;
}

export interface Settings {
  currency: "VND" | "USD";
  monthlyBudget: number;
  monthlyIncome: number;
  name: string;
}

export interface AppState {
  transactions: Transaction[];
  goals: Goal[];
  settings: Settings;
}

export interface Insight {
  title: string;
  detail: string;
  /** Estimated monthly saving if acted on, in the user's currency. 0 if not applicable. */
  monthlySaving: number;
  kind: "leak" | "win" | "warning" | "tip";
}

export interface InsightReport {
  headline: string;
  healthScore: number;
  insights: Insight[];
}
