import "server-only";
import { CATEGORY_IDS } from "./categories";

/**
 * AI layer: OpenRouter's chat-completions API, restricted to FREE models (ids ending in ":free").
 *
 * Free models are often rate-limited upstream, so every request walks a chain of free models
 * and moves on when one is busy, errors, times out or returns nothing usable.
 *
 * Env:
 *   OPENROUTER_API_KEY   required
 *   POCKETPILOT_MODELS   optional comma-separated override of the model chain (must all be ":free")
 *   POCKETPILOT_ALLOW_PAID=1  explicit opt-in to allow non-free models (off by default: zero-cost guarantee)
 */

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

/** Free models that support structured JSON output AND image input (needed for receipts). Order = preference. */
const DEFAULT_JSON_MODELS = [
  "particle-ai/particle-1:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "inclusionai/ling-3.2-flash:free",
];

/** Chat doesn't need structured output, so it can also fall back to Gemma. */
const DEFAULT_CHAT_MODELS = [...DEFAULT_JSON_MODELS, "google/gemma-4-31b-it:free", "google/gemma-4-26b-a4b-it:free"];

const ATTEMPT_TIMEOUT_MS = 40_000;

export function aiEnabled(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY);
}

const allowPaid = () => process.env.POCKETPILOT_ALLOW_PAID === "1";

/** Drop anything that isn't free unless paid models were explicitly allowed. */
function freeOnly(models: string[]): string[] {
  return allowPaid() ? models : models.filter((m) => m.endsWith(":free"));
}

function chain(kind: "json" | "chat"): string[] {
  const override = process.env.POCKETPILOT_MODELS?.split(",").map((s) => s.trim()).filter(Boolean);
  const list = freeOnly(override?.length ? override : kind === "json" ? DEFAULT_JSON_MODELS : DEFAULT_CHAT_MODELS);
  if (!list.length) throw new AIError("No free models configured (POCKETPILOT_MODELS must contain ':free' models).", 500);
  return list;
}

export function modelName(): string | null {
  return aiEnabled() ? chain("json")[0] : null;
}

export class AIError extends Error {
  constructor(
    message: string,
    public status = 502,
    /** Worth trying the next model in the chain? */
    public retryable = false,
  ) {
    super(message);
  }
}

/** Best-effort per-IP rate limit so a public demo can't be hammered. Resets on cold start. */
const hits = new Map<string, { count: number; reset: number }>();
export function rateLimited(req: Request, limit = 30, windowMs = 10 * 60 * 1000): boolean {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const cur = hits.get(ip);
  if (!cur || cur.reset < now) {
    hits.set(ip, { count: 1, reset: now + windowMs });
    return false;
  }
  cur.count++;
  return cur.count > limit;
}

export function errorMessage(err: unknown): { message: string; status: number } {
  if (err instanceof AIError) return { message: err.message, status: err.status };
  return { message: err instanceof Error ? err.message : "Unknown error", status: 500 };
}

export interface ImageInput {
  data: string;
  mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
}

interface JSONRequest {
  system: string;
  text: string;
  image?: ImageInput;
  schemaName: string;
  schema: Record<string, unknown>;
  /** Called with the parsed JSON; throw to reject the answer and try the next model. */
  validate?: (value: unknown) => void;
}

/** One-shot request whose reply must match a JSON schema. Returns the parsed JSON. */
export async function generateJSON<T>(req: JSONRequest): Promise<{ value: T; model: string }> {
  const userContent: unknown[] = [];
  if (req.image) userContent.push({ type: "image_url", image_url: { url: `data:${req.image.mediaType};base64,${req.image.data}` } });
  userContent.push({ type: "text", text: req.text });

  return withFallback(chain("json"), async (model) => {
    const res = await openrouter({
      model,
      max_tokens: 8000,
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: userContent },
      ],
      response_format: { type: "json_schema", json_schema: { name: req.schemaName, strict: true, schema: req.schema } },
    });
    const data = (await res.json()) as { choices?: { message?: { content?: string | null } }[]; error?: { message?: string } };
    if (data.error) throw new AIError(data.error.message ?? "AI error", 502, true);
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new AIError("Empty answer", 502, true);
    let value: unknown;
    try {
      value = JSON.parse(stripFences(text));
    } catch {
      throw new AIError("Answer was not valid JSON", 502, true);
    }
    try {
      req.validate?.(value);
    } catch (e) {
      throw new AIError(e instanceof Error ? e.message : "Answer failed validation", 502, true);
    }
    return { value: value as T, model };
  });
}

interface ChatRequest {
  system: string;
  context: string;
  messages: { role: "user" | "assistant"; content: string }[];
  signal?: AbortSignal;
}

/** Streaming chat. Picks the first free model that starts streaming, then yields text chunks. */
export async function* streamChat(req: ChatRequest): AsyncGenerator<string> {
  // Fallback happens before the first token: once a model streams, we stay with it.
  const res = await withFallback(chain("chat"), (model) =>
    openrouter(
      {
        model,
        max_tokens: 4000,
        stream: true,
        messages: [{ role: "system", content: `${req.system}\n\n${req.context}` }, ...req.messages],
      },
      req.signal,
    ),
  );
  if (!res.body) throw new AIError("The AI returned no stream.");

  // Server-sent events: lines of `data: {json}`, ending with `data: [DONE]`.
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") return;
      let json: { choices?: { delta?: { content?: string } }[]; error?: { message?: string } };
      try {
        json = JSON.parse(payload);
      } catch {
        continue; // keep-alive comment or partial line
      }
      if (json.error) throw new AIError(json.error.message ?? "AI stream error.");
      const delta = json.choices?.[0]?.delta?.content;
      if (delta) yield delta;
    }
  }
}

/** Try each model in turn; move on when one is rate-limited, failing, slow or unusable. */
async function withFallback<T>(models: string[], attempt: (model: string) => Promise<T>): Promise<T> {
  let last: unknown;
  for (const model of models) {
    try {
      return await attempt(model);
    } catch (e) {
      last = e;
      const retryable = e instanceof AIError ? e.retryable : e instanceof Error && (e.name === "TimeoutError" || e.name === "TypeError");
      if (!retryable) throw e;
      console.warn(`[ai] ${model} failed, trying next free model:`, e instanceof Error ? e.message : e);
    }
  }
  if (last instanceof AIError && last.status === 429) throw last;
  throw new AIError("All free AI models are busy right now - please try again in a minute.", 503);
}

async function openrouter(body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
  const model = String(body.model);
  if (!allowPaid() && !model.endsWith(":free")) {
    throw new AIError(`Refusing to call non-free model "${model}" (zero-cost mode).`, 500);
  }
  const timeout = AbortSignal.timeout(ATTEMPT_TIMEOUT_MS);
  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "X-Title": "PocketPilot",
    },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!res.ok) {
    let detail = "";
    try {
      const j = (await res.json()) as { error?: { message?: string } };
      detail = j.error?.message ?? "";
    } catch {
      /* non-JSON error body */
    }
    if (res.status === 401) throw new AIError("The AI key on the server is invalid.", 500);
    if (res.status === 402) throw new AIError("The AI account needs attention (402). Offline features still work.", 402, true);
    if (res.status === 429) throw new AIError("The AI is busy right now - please retry in a minute.", 429, true);
    // 4xx like "model doesn't support this parameter" or 5xx upstream errors: try the next model.
    throw new AIError(`AI service error (${res.status})${detail ? `: ${detail}` : ""}.`, 502, true);
  }
  return res;
}

function stripFences(s: string): string {
  return s.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
}

export const TRANSACTIONS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["transactions"],
  properties: {
    transactions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["date", "amount", "type", "category", "merchant", "note"],
        properties: {
          date: { type: "string", description: "YYYY-MM-DD" },
          amount: { type: "number", description: "Positive number in the user's currency" },
          type: { type: "string", enum: ["expense", "income"] },
          category: { type: "string", enum: CATEGORY_IDS },
          merchant: { type: "string", description: "Short clean merchant or payer name, Title Case" },
          note: { type: "string", description: "Optional short note, empty string if none" },
        },
      },
    },
  },
};

export const INSIGHTS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "healthScore", "insights"],
  properties: {
    headline: { type: "string" },
    healthScore: { type: "integer", description: "0-100" },
    insights: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "detail", "monthlySaving", "kind"],
        properties: {
          title: { type: "string" },
          detail: { type: "string" },
          monthlySaving: { type: "number" },
          kind: { type: "string", enum: ["leak", "win", "warning", "tip"] },
        },
      },
    },
  },
};
