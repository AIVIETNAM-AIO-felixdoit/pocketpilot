import { aiEnabled, errorMessage, rateLimited, streamChat } from "@/lib/ai";

export const maxDuration = 120;

interface Body {
  snapshot: string;
  messages: { role: "user" | "assistant"; content: string }[];
}

const SYSTEM = `You are PocketPilot, a friendly money coach chatting with a university student.
A JSON snapshot of their real finances is provided in <snapshot>. Ground every answer in it: quote their actual merchants, amounts, budget and goals.

Style:
- Reply in the same language the student writes in (Vietnamese or English).
- Short and conversational: usually 2-5 sentences or a tight bullet list. Use simple markdown (bold, bullets) only when it helps.
- Do the math for them (e.g. "cutting 3 milk teas a week saves about 600,000₫ a month, so your laptop goal arrives 2 months sooner").
- Be encouraging and practical; suggest student-realistic actions (cooking, student discounts, sharing subscriptions, pausing a habit for a week).
- You are not a licensed financial advisor: for loans, investing or legal questions, give general education and suggest a trusted adult or professional for big decisions. Never push risky investments or crypto.`;

export async function POST(req: Request) {
  if (!aiEnabled()) return Response.json({ error: "AI is not configured on this server." }, { status: 503 });
  if (rateLimited(req)) return Response.json({ error: "Too many requests - slow down a little." }, { status: 429 });

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const messages = (body.messages ?? []).slice(-16).map((m) => ({
    role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
    content: String(m.content).slice(0, 4000),
  }));
  if (!messages.length || messages[0].role !== "user") {
    return Response.json({ error: "Conversation must start with a user message." }, { status: 400 });
  }
  const snapshot = String(body.snapshot ?? "").slice(0, 40_000);

  const abort = new AbortController();
  const encoder = new TextEncoder();
  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const chunk of streamChat({ system: SYSTEM, context: `<snapshot>\n${snapshot}\n</snapshot>`, messages, signal: abort.signal })) {
          controller.enqueue(encoder.encode(chunk));
        }
      } catch (err) {
        if (!abort.signal.aborted) controller.enqueue(encoder.encode(`\n\n⚠️ ${errorMessage(err).message}`));
      } finally {
        controller.close();
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(readable, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
