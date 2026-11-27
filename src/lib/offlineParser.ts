import { guessCategory } from "./categories";
import { toISO, uid } from "./format";
import type { Transaction } from "./types";

/**
 * Rule-based fallback used when no AI key is configured (or the AI call fails).
 * Handles the most common Vietnamese bank SMS / app notification formats and simple CSV lines:
 *   "TK 1903xxx -45,000VND luc 08:12 26/11. ND: PHUC LONG"
 *   "2026-11-20, Grab, 35000"
 *   "milk tea 45k"
 */
export function offlineParse(text: string, year = new Date().getFullYear()): Transaction[] {
  const out: Transaction[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    const amount = findAmount(line);
    if (!amount) continue;

    const date = findDate(line, year) ?? toISO(new Date());
    const isIncome = /\+\s?\d/.test(line) || /\b(nhan|nhận|received|salary|luong|lương|hoc bong|scholarship)\b/i.test(line);
    const merchant = findMerchant(line);
    const category = isIncome ? "income" : guessCategory(line);
    out.push({
      id: uid(),
      date,
      amount,
      type: isIncome ? "income" : "expense",
      category: category === "income" && !isIncome ? "other" : category,
      merchant,
      source: "offline-parser",
    });
  }
  return out;
}

function findAmount(line: string): number | null {
  // 45,000VND / 45.000 đ / 1,500,000 VND
  const vnd = line.match(/[+-]?\s?(\d{1,3}(?:[.,]\d{3})+|\d+)\s?(?:vnd|vnđ|đ|d\b)/i);
  if (vnd) return Number(vnd[1].replace(/[.,]/g, ""));
  // 45k / 1.5m / 1tr
  const short = line.match(/(\d+(?:[.,]\d+)?)\s?(k|m|tr|triệu|trieu)\b/i);
  if (short) {
    const n = Number(short[1].replace(",", "."));
    const unit = short[2].toLowerCase();
    return Math.round(unit === "k" ? n * 1_000 : n * 1_000_000);
  }
  // CSV-ish: last bare number on the line
  const nums = [...line.matchAll(/(?<![\d/-])(\d{4,})(?![\d/-])/g)].map((m) => Number(m[1]));
  const last = nums.filter((n) => n < 1_000_000_000 && !(n >= 1900 && n <= 2100)).pop();
  return last ?? null;
}

function findDate(line: string, year: number): string | null {
  const iso = line.match(/(20\d{2})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dm = line.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (dm) {
    const d = Number(dm[1]);
    const m = Number(dm[2]);
    let y = dm[3] ? Number(dm[3]) : year;
    if (y < 100) y += 2000;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) return toISO(new Date(y, m - 1, d));
  }
  return null;
}

function findMerchant(line: string): string {
  const nd = line.match(/(?:ND|Noi dung|Nội dung|Desc(?:ription)?)\s*[:\-]\s*(.+)$/i);
  let s = nd ? nd[1] : line;
  s = s
    .replace(/[+-]?\s?\d[\d.,]*\s?(vnd|vnđ|đ|k|m|tr)\b/gi, "")
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, "")
    .replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, "")
    .replace(/\bluc \d{1,2}:\d{2}\b/gi, "")
    .replace(/TK\s?\S+/gi, "")
    .replace(/\b\d{4,}\b/g, "")
    .replace(/[,;|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return "Unknown";
  return s
    .split(" ")
    .slice(0, 5)
    .map((w) => (w.length > 2 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase()))
    .join(" ");
}
