import { CATEGORY_IDS } from "@/lib/categories";
import { offlineParse } from "@/lib/offlineParser";
import { aiEnabled, errorMessage, generateJSON, rateLimited, TRANSACTIONS_SCHEMA, type ImageInput } from "@/lib/ai";
import { uid } from "@/lib/format";
import type { CategoryId, Transaction } from "@/lib/types";

export const maxDuration = 60;

const MAX_TEXT = 20_000;
const MAX_IMAGE_B64 = 7_000_000; // ~5MB image
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

interface Body {
  text?: string;
  image?: { data: string; mediaType: string };
  currency?: "VND" | "USD";
  today?: string;
}

const SYSTEM = `You turn messy personal-finance input from a university student into clean transactions.
Input can be Vietnamese or English bank SMS / app notifications, copied bank statements, CSV rows, chat-style notes ("tra sua 45k"), or a photo of a receipt.

Rules:
- One transaction per real money movement. Skip balance lines, OTPs, ads and duplicates.
- amount is always positive; use type "income" for money received (+, "nhan", "chuyen tien den", salary, allowance, scholarship, refunds) and "expense" otherwise.
- Shorthand: "k" = thousand, "tr"/"m"/"trieu" = million. Vietnamese amounts use "." or "," as thousands separators.
- For a receipt photo, return ONE expense for the grand total (not each line item); put the 2-3 main items in note.
- If a date has no year, assume the most recent past occurrence relative to today. If there's no date at all, use today.
- category must be one of: ${CATEGORY_IDS.join(", ")}. Use "income" only for income. Milk tea, coffee, groceries and food delivery are "food"; Grab/Be rides and fuel are "transport"; Grab/Shopee food orders are "food"; rent, electricity, water and internet are "housing"; recurring digital services and gym are "subscriptions".
- merchant: short and human-readable in Title Case, e.g. "Phuc Long", "Grab Bike", "ShopeeFood", "Tutoring Income".
- If nothing in the input is a transaction, return an empty list.`;

export async function POST(req: Request) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const text = (body.text ?? "").slice(0, MAX_TEXT);
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today ?? "") ? body.today! : new Date().toISOString().slice(0, 10);

  if (!text.trim() && !body.image) return Response.json({ error: "Nothing to read." }, { status: 400 });

  // No key configured: degrade gracefully to the rule-based parser so the demo still works.
  if (!aiEnabled()) {
    if (body.image) {
      return Response.json({ error: "Receipt scanning needs the AI key. Paste text instead, or try the demo data." }, { status: 503 });
    }
    return Response.json({ transactions: offlineParse(text, Number(today.slice(0, 4))), mode: "offline" });
  }
  if (rateLimited(req)) return Response.json({ error: "Too many requests - slow down a little." }, { status: 429 });

  let image: ImageInput | undefined;
  if (body.image) {
    if (!IMAGE_TYPES.includes(body.image.mediaType as ImageType)) {
      return Response.json({ error: "Unsupported image type." }, { status: 400 });
    }
    if (body.image.data.length > MAX_IMAGE_B64) return Response.json({ error: "Image too large (max ~5MB)." }, { status: 413 });
    image = { data: body.image.data, mediaType: body.image.mediaType as ImageType };
  }
  const prompt = `Today is ${today}. Currency: ${body.currency ?? "VND"}.

${text ? `<input>
${text}
</input>` : "Read the attached receipt."}`;

  try {
    const { value: parsed, model } = await generateJSON<{
      transactions: { date: string; amount: number; type: "expense" | "income"; category: string; merchant: string; note?: string }[];
    }>({
      system: SYSTEM,
      text: prompt,
      image,
      schemaName: "transactions",
      schema: TRANSACTIONS_SCHEMA,
      validate: (v) => {
        if (!Array.isArray((v as { transactions?: unknown }).transactions)) throw new Error("missing transactions array");
      },
    });
    const source: Transaction["source"] = body.image ? "ai-receipt" : "ai-text";
    // Free models are less consistent than frontier ones, so normalize everything defensively.
    const transactions: Transaction[] = parsed.transactions
      .map((t) => ({ ...t, amount: Math.abs(Number(t.amount)) }))
      .filter((t) => t.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(String(t.date)))
      .map((t) => {
        const type = t.type === "income" || t.category === "income" ? "income" : "expense";
        let category = (CATEGORY_IDS.includes(t.category as CategoryId) ? t.category : "other") as CategoryId;
        if (type === "income") category = "income";
        else if (category === "income") category = "other";
        return {
          id: uid(),
          date: t.date,
          amount: t.amount,
          type,
          category,
          merchant: cleanMerchant(t.merchant) || cleanMerchant(t.note ?? "") || "Unknown",
          note: t.note || undefined,
          source,
        };
      });
    return Response.json({ transactions, mode: "ai", model });
  } catch (err) {
    // AI failed: fall back to offline parsing for text so the user isn't stuck.
    if (!body.image && text.trim()) {
      return Response.json({ transactions: offlineParse(text, Number(today.slice(0, 4))), mode: "offline", warning: errorMessage(err).message });
    }
    const { message, status } = errorMessage(err);
    return Response.json({ error: message }, { status });
  }
}

/** "PHUC LONG NGUYEN VAN CU" -> "Phuc Long Nguyen Van Cu", trimmed to a readable length. */
function cleanMerchant(raw: string): string {
  let s = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  const letters = s.replace(/[^A-Za-zÀ-ỹ]/g, "");
  if (letters && letters === letters.toUpperCase()) {
    s = s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase());
  }
  const words = s.split(" ");
  return words.length > 5 ? words.slice(0, 5).join(" ") : s;
}
