# PocketPilot - an AI money copilot for students

> Paste your bank SMS or snap a receipt. PocketPilot tracks your spending, forecasts the month, finds where money leaks, and coaches you toward your goals. No bank login, no account.

**Live demo:** https://pocketpilot-delta.vercel.app · **Demo video:** https://youtu.be/SUfw4zr_4mY

Built for the **Creators AI Winter Challenge** (open theme · Fintech / Productivity).

---

## The problem

University students live on small, irregular money: an allowance from family, a tutoring gig, maybe a scholarship. Most of it disappears in small amounts: milk tea, food delivery, Grab rides, a Shopee order at midnight. By the 25th the account is empty and nobody can say exactly where it went.

Existing budgeting apps don't fit:

- **They ask for too much.** Bank linking isn't available for most local banks, and typing in every transaction by hand lasts about a week.
- **They look backwards.** A pie chart of last month doesn't tell you whether you can afford a concert ticket *this* weekend.
- **They're generic.** "Make a budget" isn't advice. "Your 14 milk teas this month cost 890k, which is 3 weeks of your laptop savings" is.

## The solution

PocketPilot meets students where their money data already is, then turns it into decisions:

1. **Capture in seconds, without a bank login.** Paste the SMS or app notifications your bank already sends you (Vietnamese or English, any bank format), a copied statement, CSV rows, or quick notes like `tra sua 45k`. Or take a photo of a receipt. The AI pulls out clean transactions with merchants and categories, and you review them before saving.
2. **See the month before it happens.** "Safe to spend today", a month-end forecast that treats rent and bills as one-off costs (so the forecast isn't skewed), and a money health score with a visible breakdown of how it's calculated.
3. **Find the leaks automatically.** *Habit radar* flags small purchases you repeat often. *Subscription detection* finds recurring charges and shows what they cost per year.
4. **Ask "what if?"** Drag sliders such as "−15% food" or "−40% transport" and watch the savings curve and your goal date move.
5. **Get a coach that knows your numbers.** An AI monthly report (leaks, risks, wins, next steps, each with an estimated monthly saving) and a chat coach that answers questions like *"Can I afford a 1.2M ticket this weekend?"* using your real budget, habits and goals.

## Who it's for

- Students and young people on tight, irregular budgets, especially in Vietnam (VND, local merchants, Vietnamese bank SMS formats, bilingual chat).
- Anyone who finds manual expense tracking too tedious to stick with.
- It works in USD too.

## What makes it different

| | Typical budget app | PocketPilot |
|---|---|---|
| Data entry | Bank linking or manual typing | Paste the SMS you already get, or snap a receipt |
| Language | English-first | Vietnamese and English input, bilingual coach |
| Time horizon | Last month | Today ("safe to spend") and month-end forecast |
| Advice | Generic tips | Uses your actual merchants, counts and goal dates |
| Privacy | Account + cloud database | No account; data stays in your browser |
| Without AI | n/a | Still works: offline rule-based parser and all analytics run locally |

## Features

- **Dashboard:** safe-to-spend, spent vs budget, projected month-end, health score (0-100 with breakdown), spending-pace chart with projection and budget line, category donut, habit radar, recurring charges.
- **Add:** AI text extraction (bank SMS, statements, CSV, notes), AI receipt scanning (photos are downscaled in the browser before upload), manual entry with automatic category guessing, and an editable preview before saving.
- **Transactions:** search, filter, recategorize inline, delete, export to CSV.
- **What-if simulator:** per-category sliders and presets, 6/12/24-month savings path, goal ETA ("7 months sooner").
- **Goals:** progress, ETA from your real saving pace, deadline check ("needs 450k/mo to make it"), quick "put aside" buttons.
- **AI monthly report:** headline, health score and 4-6 specific insights with estimated monthly savings.
- **AI coach:** streaming chat grounded in your financial snapshot; replies in the language you write in.
- **Also:** light and dark themes, mobile layout with bottom navigation, demo data on first visit, VND/USD.

## How it works

```
Browser (Next.js client)                          Server (Next.js route handlers on Vercel)
──────────────────────────                        ─────────────────────────────────────────
localStorage  ── transactions, goals, settings
analytics.ts  ── forecast, habits, recurring,
                 health score, what-if (all local)
snapshot.ts   ── compact JSON summary  ─────────▶ /api/insights  ─┐
paste / photo ─────────────────────────────────▶ /api/extract   ─┼─▶ LLM (key stays server-side)
chat ──────────────────────────────────────────▶ /api/coach     ─┘     (OpenRouter, free models only)
                                                                         structured JSON output / streaming
                                                  /api/status   (is AI configured?)
```

- **Zero-cost AI layer (`src/lib/ai.ts`):** uses only **free** models on OpenRouter (ids ending in `:free`). A code-level guard refuses any paid model unless you explicitly opt in. Free models are often rate-limited, so each request walks a **fallback chain** (Particle-1 → Nemotron 3.5 Super VL → Ling 3.2 Flash, plus Gemma 4 for chat) and moves on when one is busy, slow or returns invalid JSON.
- **Defensive normalization:** free models are less consistent than frontier ones, so the server validates every answer, fixes casing (`PHUC LONG` → `Phuc Long`), clamps amounts and fixes category/type mismatches before anything reaches the UI.
- **Structured outputs:** `/api/extract` and `/api/insights` ask the model for JSON that must match a schema (`output_config.format`), so the UI always gets valid transactions and insights.
- **Streaming:** `/api/coach` streams tokens so replies appear as they're written.
- **Privacy by design:** the AI never sees your full history. It gets a summary (category totals, habits, recurring charges, goals, last 40 transactions) and only when you ask for a report or chat.
- **Graceful degradation:** if no API key is set, or the AI call fails, text import falls back to a rule-based parser (`offlineParser.ts`), and every chart, forecast and simulator still works.
- **Abuse protection:** input size caps and a best-effort per-IP rate limit on the AI routes.
- **Safety:** the coach is told it is not a licensed advisor, to avoid pushing risky investments, and to point to a trusted adult or professional for big decisions. Server-side refusal fallback is enabled.

## Tech stack

- **Next.js 16** (App Router, route handlers) + **React 19** + **TypeScript**
- **Tailwind CSS v4**
- **Recharts** for charts (colorblind-validated categorical palette, single y-axis, tooltips on every chart)
- **LLM:** free models via **OpenRouter** (Particle-1, NVIDIA Nemotron 3.5 Super VL, InclusionAI Ling 3.2 Flash, Google Gemma 4). Running cost: **$0**.
- **lucide-react** icons
- Deployed on **Vercel**

## Run it locally

```bash
git clone <this repo>
cd pocketpilot
npm install
cp .env.example .env.local   # then paste a free OpenRouter API key into .env.local
npm run dev                  # http://localhost:3000
```

Without a key the app runs in **offline mode**: demo data, dashboard, simulator, goals and the rule-based text parser all work. The receipt scanner, AI report and coach need the key. If every free model is busy, text import automatically falls back to the offline parser.

## Deploy to Vercel

1. Push this repo to GitHub and import it at [vercel.com/new](https://vercel.com/new).
2. Add the environment variable `OPENROUTER_API_KEY` (optionally `POCKETPILOT_MODELS` to change the free-model chain).
3. Deploy. The sidebar badge shows **"AI connected"** when a key is detected; hover it to see the model.

## Project structure

```
src/
  app/
    api/extract/route.ts    # text/receipt → transactions (structured output, offline fallback)
    api/insights/route.ts   # monthly AI report (structured output)
    api/coach/route.ts      # streaming chat coach
    api/status/route.ts     # is AI configured?
    layout.tsx, page.tsx, globals.css
  components/               # AppShell, Dashboard, InsightsPanel, AddTransactions,
                            # Transactions, WhatIf, Goals, Coach, SettingsPanel, ui
  lib/
    analytics.ts            # forecast, habits, recurring detection, health score, what-if
    offlineParser.ts        # rule-based parser for VN bank SMS / CSV / shorthand
    categories.ts           # categories, keywords (VI + EN), fixed chart colors
    snapshot.ts             # privacy-friendly summary sent to the AI
    sample.ts               # deterministic demo data (a student in HCMC)
    store.tsx               # localStorage-backed state
    ai.ts                   # free-model chain on OpenRouter, paid-model guard, schemas, rate limit
```

## Roadmap

- Forward bank SMS automatically (Android share target / iOS Shortcut) for zero-effort capture.
- Shared budgets for roommates (split rent, utilities, groceries).
- Optional encrypted cloud sync across devices.
- Push nudges ("You've spent 70% of this week's food budget by Wednesday").
- Full Vietnamese interface.

## Disclosure: AI assistance and third-party resources

- **AI in the product:** PocketPilot calls free open models through OpenRouter (Particle-1, NVIDIA Nemotron 3.5 Super VL, InclusionAI Ling 3.2 Flash, Google Gemma 4) for transaction extraction, receipt reading, the monthly report and the coach.
- **AI in development:** this project was built with help from an AI coding assistant (Claude Code), which generated much of the code under my direction. I chose the concept, features and design, and I reviewed, tested and can explain the implementation.
- **Open-source libraries:** Next.js, React, Tailwind CSS, Recharts and lucide-react, each under its own license.
- **Demo data** is synthetic, generated by `src/lib/sample.ts`. "Minh" is a fictional student. Merchant names are used only as realistic example labels.

## License

MIT
