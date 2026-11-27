"use client";

import { useRef, useState } from "react";
import { Camera, ClipboardPaste, PenLine, Sparkles, Trash2, Upload, Wand2, Check } from "lucide-react";
import { CATEGORIES, guessCategory } from "@/lib/categories";
import { formatMoney, todayISO, uid } from "@/lib/format";
import { SAMPLE_BANK_TEXT } from "@/lib/sample";
import { useStore } from "@/lib/store";
import type { CategoryId, Transaction } from "@/lib/types";
import { Button, Card, CardTitle, Field, inputCls, Spinner, StatusPill } from "./ui";

type Mode = "paste" | "receipt" | "manual";

export function AddTransactions({ aiReady, onDone }: { aiReady: boolean; onDone: () => void }) {
  const { state, addTransactions } = useStore();
  const cur = state.settings.currency;
  const [mode, setMode] = useState<Mode>("paste");
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<Transaction[] | null>(null);
  const [parseMode, setParseMode] = useState<"ai" | "offline" | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function callExtract(payload: Record<string, unknown>) {
    setLoading(true);
    setError(null);
    setWarning(null);
    setPreview(null);
    setAdded(null);
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, currency: cur, today: todayISO() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setPreview(data.transactions);
      setParseMode(data.mode);
      if (data.warning) setWarning(`AI unavailable (${data.warning}) - used the offline parser instead.`);
      if (!data.transactions.length) setError("Couldn't find any transactions in that. Try another format?");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function onFile(file: File) {
    if (!file.type.startsWith("image/")) return setError("Please choose an image.");
    const resized = await downscale(file);
    setImageUrl(resized.dataUrl);
    await callExtract({ image: { data: resized.base64, mediaType: resized.mediaType } });
  }

  function commit() {
    if (!preview?.length) return;
    addTransactions(preview);
    setAdded(preview.length);
    setPreview(null);
    setText("");
    setImageUrl(null);
  }

  const edit = (id: string, patch: Partial<Transaction>) => setPreview((p) => p?.map((t) => (t.id === id ? { ...t, ...patch } : t)) ?? null);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Add transactions</h1>
        <p className="text-sm text-ink-3">No bank login needed. Paste what your bank already sends you, snap a receipt, or type it in.</p>
      </div>

      <div className="inline-flex rounded-xl border border-line bg-surface p-1" role="tablist">
        {(
          [
            ["paste", ClipboardPaste, "Paste bank SMS"],
            ["receipt", Camera, "Scan receipt"],
            ["manual", PenLine, "Manual"],
          ] as const
        ).map(([id, Icon, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={mode === id}
            onClick={() => {
              setMode(id);
              setPreview(null);
              setError(null);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition ${mode === id ? "bg-accent text-accent-ink" : "text-ink-2 hover:text-ink"}`}
          >
            <Icon size={15} aria-hidden /> {label}
          </button>
        ))}
      </div>

      {added != null && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-good-soft px-4 py-3 text-sm text-good">
          <Check size={16} aria-hidden /> Added {added} transaction{added === 1 ? "" : "s"}.
          <Button variant="ghost" className="ml-auto !py-1 text-good" onClick={onDone}>
            See dashboard →
          </Button>
        </div>
      )}

      {mode === "paste" && (
        <Card>
          <CardTitle
            sub="Bank SMS, app notifications, a copied statement, CSV rows, or quick notes like “tra sua 45k”. Vietnamese and English both work."
            action={
              <Button variant="ghost" onClick={() => setText(SAMPLE_BANK_TEXT)}>
                <Wand2 size={14} /> Try a sample
              </Button>
            }
          >
            Paste anything with money in it
          </CardTitle>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={7}
            placeholder={"TK 1903xxxx -45,000VND luc 08:12 26/11. ND: PHUC LONG\ngrab to campus 32k\n2026-11-20, Shopee, 249000"}
            className={`${inputCls} font-mono text-[13px] leading-relaxed`}
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button onClick={() => callExtract({ text })} disabled={!text.trim() || loading}>
              {loading ? <Spinner size={14} /> : <Sparkles size={15} />} {loading ? "Reading…" : aiReady ? "Extract with AI" : "Extract"}
            </Button>
            <span className="text-xs text-ink-3">
              {aiReady ? "AI cleans up merchants and picks categories." : "Offline mode: rule-based parser (add an API key for AI)."}
            </span>
          </div>
        </Card>
      )}

      {mode === "receipt" && (
        <Card>
          <CardTitle sub="Take a photo of a receipt or upload a screenshot of a payment. AI reads the total, the shop and the date.">
            Scan a receipt
          </CardTitle>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
          />
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) onFile(f);
            }}
            className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-line bg-surface-2 px-6 py-10 text-center"
          >
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl} alt="Receipt preview" className="max-h-56 rounded-lg shadow" />
            ) : (
              <Upload size={28} className="text-ink-3" aria-hidden />
            )}
            <p className="text-sm text-ink-2">{loading ? "Reading your receipt…" : "Drop an image here, or"}</p>
            <Button onClick={() => fileRef.current?.click()} disabled={!aiReady || loading}>
              {loading ? <Spinner size={14} /> : <Camera size={15} />} {imageUrl ? "Choose another" : "Take photo / upload"}
            </Button>
            {!aiReady && <p className="text-xs text-ink-3">Receipt scanning needs the AI key on the server.</p>}
          </div>
        </Card>
      )}

      {mode === "manual" && <ManualForm onAdd={(t) => { addTransactions([t]); setAdded(1); }} />}

      {error && <p className="rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
      {warning && <p className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">{warning}</p>}

      {preview && preview.length > 0 && (
        <Card>
          <CardTitle
            sub="Check and fix anything before saving."
            action={
              <StatusPill status={parseMode === "ai" ? "good" : "info"}>{parseMode === "ai" ? "Read by AI" : "Offline parser"}</StatusPill>
            }
          >
            Found {preview.length} transaction{preview.length === 1 ? "" : "s"}
          </CardTitle>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-3">
                  <th className="pb-2 font-medium">Date</th>
                  <th className="pb-2 font-medium">Merchant</th>
                  <th className="pb-2 font-medium">Category</th>
                  <th className="pb-2 text-right font-medium">Amount</th>
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {preview.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 pr-2">
                      <input type="date" value={t.date} onChange={(e) => edit(t.id, { date: e.target.value })} className={`${inputCls} !py-1`} />
                    </td>
                    <td className="py-2 pr-2">
                      <input value={t.merchant} onChange={(e) => edit(t.id, { merchant: e.target.value })} className={`${inputCls} !py-1`} />
                      {t.note && <div className="mt-0.5 truncate text-xs text-ink-3">{t.note}</div>}
                    </td>
                    <td className="py-2 pr-2">
                      <select
                        value={t.category}
                        onChange={(e) => {
                          const c = e.target.value as CategoryId;
                          edit(t.id, { category: c, type: c === "income" ? "income" : "expense" });
                        }}
                        className={`${inputCls} !py-1`}
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.emoji} {c.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className={`num py-2 pr-2 text-right font-medium ${t.type === "income" ? "text-good" : ""}`}>
                      {t.type === "income" ? "+" : "−"}
                      {formatMoney(t.amount, cur)}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        onClick={() => setPreview((p) => p?.filter((x) => x.id !== t.id) ?? null)}
                        className="rounded-lg p-1.5 text-ink-3 hover:bg-bad-soft hover:text-bad"
                        aria-label="Remove"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex gap-2">
            <Button onClick={commit}>
              <Check size={15} /> Save {preview.length} transaction{preview.length === 1 ? "" : "s"}
            </Button>
            <Button variant="ghost" onClick={() => setPreview(null)}>
              Discard
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

function ManualForm({ onAdd }: { onAdd: (t: Transaction) => void }) {
  const [merchant, setMerchant] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState<CategoryId | "auto">("auto");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(amount.replace(/[^\d.]/g, ""));
    if (!merchant.trim() || !n) return;
    const cat = category === "auto" ? guessCategory(merchant) : category;
    onAdd({ id: uid(), date, amount: n, merchant: merchant.trim(), category: cat, type: cat === "income" ? "income" : "expense", source: "manual" });
    setMerchant("");
    setAmount("");
  }

  return (
    <Card>
      <CardTitle sub="Category is guessed from the name if you leave it on Auto.">Add one manually</CardTitle>
      <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <Field label="What / where">
            <input value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="e.g. Phuc Long" className={inputCls} />
          </Field>
        </div>
        <Field label="Amount">
          <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="45000" className={inputCls} />
        </Field>
        <Field label="Date">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Category">
          <select value={category} onChange={(e) => setCategory(e.target.value as CategoryId | "auto")} className={inputCls}>
            <option value="auto">✨ Auto</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.emoji} {c.label}
              </option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2 lg:col-span-5">
          <Button type="submit" disabled={!merchant.trim() || !amount}>
            <Check size={15} /> Add transaction
          </Button>
        </div>
      </form>
    </Card>
  );
}

/** Downscale big phone photos before upload: faster, cheaper, and well within the API's image limits. */
async function downscale(file: File, maxSide = 1600): Promise<{ base64: string; mediaType: string; dataUrl: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  return { base64: dataUrl.split(",")[1], mediaType: "image/jpeg", dataUrl };
}
