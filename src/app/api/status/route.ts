import { connection } from "next/server";
import { aiEnabled, modelName } from "@/lib/ai";

export async function GET() {
  await connection(); // evaluate per request, so adding the key on Vercel takes effect without a rebuild
  return Response.json({ ai: aiEnabled(), model: modelName() });
}
