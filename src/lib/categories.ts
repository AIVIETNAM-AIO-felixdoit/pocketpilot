import type { CategoryId } from "./types";

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  emoji: string;
  /** CSS variable holding this category's fixed chart color. Color follows the entity, never its rank. */
  colorVar: string;
  keywords: string[];
}

// Fixed slot order (validated categorical palette). Never re-assigned when filters change.
export const CATEGORIES: CategoryMeta[] = [
  {
    id: "food",
    label: "Food & drinks",
    emoji: "🍜",
    colorVar: "var(--series-1)",
    keywords: [
      "food", "cafe", "coffee", "tea", "milk tea", "boba", "lunch", "dinner", "breakfast", "restaurant",
      "pho", "bun", "com", "banh mi", "highlands", "phuc long", "starbucks", "kfc", "lotteria", "jollibee",
      "grabfood", "shopeefood", "baemin", "tra sua", "trà sữa", "cà phê", "ca phe", "an trua", "ăn", "quán",
      "bakery", "pizza", "gongcha", "koi", "circle k", "7-eleven", "familymart", "bach hoa xanh", "winmart",
      "grocery", "supermarket", "snack",
    ],
  },
  {
    id: "transport",
    label: "Transport",
    emoji: "🛵",
    colorVar: "var(--series-2)",
    keywords: [
      "grab", " be ", "xanh sm", "gojek", "taxi", "bus", "xe buyt", "xăng", "xang", "petrol", "fuel",
      "petrolimex", "parking", "gui xe", "gửi xe", "metro", "train", "uber", "vietjet", "flight",
    ],
  },
  {
    id: "housing",
    label: "Rent & bills",
    emoji: "🏠",
    colorVar: "var(--series-3)",
    keywords: [
      "rent", "tien nha", "tiền nhà", "tien phong", "phòng trọ", "dien", "điện", "nuoc", "nước",
      "electric", "water", "internet", "wifi", "fpt", "viettel", "vnpt", "evn", "dorm", "ktx",
    ],
  },
  {
    id: "education",
    label: "Education",
    emoji: "📚",
    colorVar: "var(--series-4)",
    keywords: [
      "tuition", "hoc phi", "học phí", "book", "sách", "sach", "fahasa", "course", "khoa hoc", "udemy",
      "coursera", "ielts", "toeic", "photocopy", "in ấn", "print", "stationery", "van phong pham",
    ],
  },
  {
    id: "shopping",
    label: "Shopping",
    emoji: "🛍️",
    colorVar: "var(--series-5)",
    keywords: [
      "shopee", "lazada", "tiki", "tiktok shop", "uniqlo", "zara", "h&m", "clothes", "quan ao", "quần áo",
      "shoes", "giay", "cosmetic", "my pham", "guardian", "watsons", "hasaki", "electronics", "thegioididong",
    ],
  },
  {
    id: "entertainment",
    label: "Fun & social",
    emoji: "🎮",
    colorVar: "var(--series-6)",
    keywords: [
      "cgv", "lotte cinema", "galaxy", "movie", "phim", "karaoke", "game", "steam", "concert", "bar",
      "beer", "bia", "party", "travel", "du lich", "ticket", "bowling", "billiard",
    ],
  },
  {
    id: "subscriptions",
    label: "Subscriptions",
    emoji: "🔁",
    colorVar: "var(--series-7)",
    keywords: [
      "netflix", "spotify", "youtube premium", "icloud", "google one", "apple", "chatgpt", "claude",
      "canva", "notion", "subscription", "goi cuoc", "gói cước", "membership", "gym", "fptplay", "vieon",
    ],
  },
  {
    id: "health",
    label: "Health",
    emoji: "💊",
    colorVar: "var(--series-8)",
    keywords: [
      "pharmacy", "nha thuoc", "nhà thuốc", "long chau", "pharmacity", "doctor", "hospital", "benh vien",
      "clinic", "dental", "nha khoa", "medicine", "thuoc", "insurance", "bao hiem",
    ],
  },
  {
    id: "other",
    label: "Other",
    emoji: "📦",
    colorVar: "var(--series-other)",
    keywords: [],
  },
  {
    id: "income",
    label: "Income",
    emoji: "💰",
    colorVar: "var(--status-good)",
    keywords: [
      "salary", "luong", "lương", "allowance", "tro cap", "trợ cấp", "scholarship", "hoc bong", "học bổng",
      "freelance", "part-time", "part time", "tutor", "gia su", "gia sư", "refund", "hoan tien", "nhận tiền",
      "chuyen tien tu", "received", "bo me", "bố mẹ", "me gui", "mẹ gửi",
    ],
  },
];

export const EXPENSE_CATEGORIES = CATEGORIES.filter((c) => c.id !== "income");

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as CategoryId[];

export function categoryMeta(id: CategoryId): CategoryMeta {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 2];
}

export function guessCategory(text: string): CategoryId {
  const t = ` ${text.toLowerCase()} `;
  for (const c of CATEGORIES) {
    if (c.keywords.some((k) => t.includes(k))) return c.id;
  }
  return "other";
}
