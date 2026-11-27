import { toISO, uid } from "./format";
import type { AppState, CategoryId, Transaction } from "./types";

/** Deterministic PRNG so the demo looks the same for every judge. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (n: number, step = 1000) => Math.round(n / step) * step;

/**
 * A realistic month-by-month history for a university student in Ho Chi Minh City:
 * allowance from parents + part-time tutoring, shared rent, lots of milk tea and Grab rides.
 * Covers the two previous months and the current month up to today.
 */
export function buildDemoState(): AppState {
  const rand = mulberry32(2026);
  const txs: Transaction[] = [];
  const now = new Date();

  const add = (d: Date, amount: number, category: CategoryId, merchant: string, type: "expense" | "income" = "expense", note?: string) => {
    txs.push({ id: uid(), date: toISO(d), amount: round(amount), category, merchant, type, note, source: "demo" });
  };

  for (let back = 2; back >= 0; back--) {
    const y = now.getFullYear();
    const m = now.getMonth() - back;
    const first = new Date(y, m, 1);
    const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const lastDay = back === 0 ? now.getDate() : daysInMonth;
    const day = (d: number) => new Date(first.getFullYear(), first.getMonth(), d);
    // Spending drifts up a little each month - a story the AI coach can pick up on.
    const drift = 1 + (2 - back) * 0.1;

    // Fixed income & bills
    add(day(1), 5_000_000, "income", "Allowance from parents", "income");
    if (lastDay >= 2) add(day(2), 1_800_000, "housing", "Room rent (shared)");
    if (lastDay >= 5) add(day(5), 59_000, "subscriptions", "Spotify");
    if (lastDay >= 8) add(day(8), 260_000, "subscriptions", "Netflix");
    if (lastDay >= 12) add(day(12), 45_000, "subscriptions", "iCloud+");
    if (lastDay >= 14) add(day(14), 199_000, "subscriptions", "Gym membership");
    if (lastDay >= 10) add(day(10), 150_000 + rand() * 100_000, "housing", "EVN electricity");
    if (lastDay >= 10) add(day(10), 110_000, "housing", "FPT internet (split)");
    if (lastDay >= 15) add(day(15), 1_200_000 + rand() * 400_000, "income", "Tutoring - Grade 9 math", "income");
    if (lastDay >= 28) add(day(28), 800_000, "income", "Freelance poster design", "income");

    for (let d = 1; d <= lastDay; d++) {
      const date = day(d);
      const weekend = date.getDay() === 0 || date.getDay() === 6;

      // Daily food
      if (rand() < 0.75) add(date, (30_000 + rand() * 15_000) * drift, "food", rand() < 0.5 ? "Com tam near campus" : "Banh mi Huynh Hoa");
      if (rand() < 0.28) add(date, (40_000 + rand() * 30_000) * drift, "food", rand() < 0.6 ? "ShopeeFood" : "GrabFood");
      // The milk tea habit
      if (rand() < (weekend ? 0.55 : 0.28)) add(date, (45_000 + rand() * 20_000) * drift, "food", rand() < 0.5 ? "Phuc Long" : "Gong Cha");
      if (rand() < 0.1) add(date, 29_000 + rand() * 20_000, "food", "Highlands Coffee");
      // Transport
      if (rand() < 0.25) add(date, (22_000 + rand() * 30_000) * drift, "transport", rand() < 0.7 ? "Grab Bike" : "Be ride");
      if (d % 7 === 0) add(date, 70_000 + rand() * 20_000, "transport", "Petrolimex fuel");
      // Weekend fun
      if (weekend && rand() < 0.25) add(date, (90_000 + rand() * 80_000) * drift, "entertainment", rand() < 0.5 ? "CGV Cinemas" : "Karaoke Nice");
      if (weekend && rand() < 0.1) add(date, 150_000 + rand() * 100_000, "food", "Hotpot with friends");
      // Shopping sprees
      if (rand() < 0.06 * drift) add(date, (120_000 + rand() * 250_000) * drift, "shopping", rand() < 0.7 ? "Shopee" : "Uniqlo");
      // Study
      if (rand() < 0.08) add(date, 20_000 + rand() * 60_000, "education", "Photocopy & printing");
      if (rand() < 0.04) add(date, 120_000 + rand() * 150_000, "education", "Fahasa books");
      // Health
      if (rand() < 0.03) add(date, 60_000 + rand() * 100_000, "health", "Long Chau pharmacy");
    }
  }

  return {
    transactions: txs.sort((a, b) => b.date.localeCompare(a.date)),
    goals: [
      { id: uid(), name: "New laptop for final-year project", target: 18_000_000, saved: 4_500_000 },
      { id: uid(), name: "Emergency fund (1 month of costs)", target: 6_000_000, saved: 2_100_000 },
    ],
    settings: { currency: "VND", monthlyBudget: 6_500_000, monthlyIncome: 7_200_000, name: "Minh" },
  };
}

export const SAMPLE_BANK_TEXT = `TK 1903xxxx8888 -45,000VND luc 08:12 26/11. ND: PHUC LONG NGUYEN VAN CU
TK 1903xxxx8888 -128,000VND luc 12:40 26/11. ND: SHOPEEFOOD don hang 2611
TK 1903xxxx8888 +1,500,000VND luc 18:02 25/11. ND: Chuyen tien hoc phi gia su lop 9
TK 1903xxxx8888 -36,000VND luc 19:15 25/11. ND: GRAB *TRIP HCM
TK 1903xxxx8888 -349,000VND luc 21:30 24/11. ND: SHOPEE PAY ao hoodie`;
