import { aiEnabled, errorMessage, generateJSON, INSIGHTS_SCHEMA, rateLimited } from "@/lib/ai";
import type { InsightReport } from "@/lib/types";

export const maxDuration = 120;

const SYSTEM = `You are PocketPilot, a warm, sharp money coach for university students (many in Vietnam, on small allowances plus part-time income).
You receive a JSON snapshot of one student's finances. Produce a short monthly report.

- headline: one punchy sentence (max 18 words) that captures the month.
- healthScore: 0-100, consistent with the rule-based score provided (stay within +/-10 of it unless the data clearly justifies otherwise).
- insights: 4 to 6 items, most valuable first. Mix kinds: "leak" (money quietly draining, e.g. a habit or forgotten subscription), "warning" (risk such as overspending pace), "win" (something they did well), "tip" (a concrete next step).
- Every insight must cite specific numbers from the snapshot (merchants, counts, amounts) and give ONE concrete, realistic action a student can take this week. No generic advice like "make a budget".
- monthlySaving: realistic monthly amount saved if they follow the action (0 for wins). Don't promise cutting essentials like rent to zero.
- Write amounts in the snapshot's currency with thousands separators (e.g. 1,250,000₫ or $45). Be encouraging, never preachy. Plain language, no markdown.`;

export async function POST(req: Request) {
  if (!aiEnabled()) return Response.json({ error: "AI is not configured on this server." }, { status: 503 });
  if (rateLimited(req)) return Response.json({ error: "Too many requests - slow down a little." }, { status: 429 });

  const snapshot = await req.text();
  if (snapshot.length > 40_000) return Response.json({ error: "Snapshot too large." }, { status: 413 });

  try {
    const { value: report } = await generateJSON<InsightReport>({
      system: SYSTEM,
      text: `<snapshot>
${snapshot}
</snapshot>`,
      schemaName: "insight_report",
      schema: INSIGHTS_SCHEMA,
      validate: (v) => {
        const r = v as Partial<InsightReport>;
        if (typeof r.headline !== "string" || !Array.isArray(r.insights) || r.insights.length === 0) throw new Error("incomplete report");
      },
    });
    report.insights = report.insights
      .filter((i) => i && typeof i.title === "string" && typeof i.detail === "string")
      .map((i) => ({ ...i, monthlySaving: Math.max(0, Number(i.monthlySaving) || 0), kind: (["leak", "win", "warning", "tip"].includes(i.kind) ? i.kind : "tip") as InsightReport["insights"][number]["kind"] }));
    report.healthScore = Math.max(0, Math.min(100, Math.round(report.healthScore)));
    return Response.json(report);
  } catch (err) {
    const { message, status } = errorMessage(err);
    return Response.json({ error: message }, { status });
  }
}
