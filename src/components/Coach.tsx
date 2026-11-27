"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, Square, Trash2 } from "lucide-react";
import { buildSnapshot } from "@/lib/snapshot";
import { useStore } from "@/lib/store";
import { Button, Card, Empty } from "./ui";

interface Msg {
  role: "user" | "assistant";
  content: string;
}

const SUGGESTIONS = [
  "Can I afford a 1.2M concert ticket this weekend?",
  "Where is my money leaking the most?",
  "Make me a survival plan for the rest of this month",
  "Mình tiết kiệm thế nào để mua laptop sớm hơn?",
];

export function Coach({ aiReady }: { aiReady: boolean }) {
  const { state } = useStore();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || streaming) return;
    const next: Msg[] = [...messages, { role: "user", content }];
    setMessages([...next, { role: "assistant", content: "" }]);
    setInput("");
    setStreaming(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshot: buildSnapshot(state), messages: next }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "The coach is unavailable right now.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMessages([...next, { role: "assistant", content: acc }]);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setMessages([...next, { role: "assistant", content: `⚠️ ${(e as Error).message}` }]);
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  return (
    <div className="flex h-[calc(100dvh-7rem)] flex-col gap-4 lg:h-[calc(100dvh-4rem)]">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">AI money coach</h1>
          <p className="text-sm text-ink-3">Knows your real numbers. Ask in English or Vietnamese.</p>
        </div>
        {messages.length > 0 && (
          <Button variant="ghost" onClick={() => setMessages([])} disabled={streaming}>
            <Trash2 size={14} /> Clear
          </Button>
        )}
      </div>

      <Card className="flex min-h-0 flex-1 flex-col !p-0">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {!aiReady ? (
            <Empty title="The coach needs an API key on the server">Set OPENROUTER_API_KEY to enable chat. Dashboard, simulator and goals work offline.</Empty>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                <Bot size={24} aria-hidden />
              </span>
              <div>
                <p className="font-medium">What would you like to figure out?</p>
                <p className="mt-1 text-sm text-ink-3">I can see your budget, spending, habits and goals.</p>
              </div>
              <div className="grid w-full max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-xl border border-line px-3 py-2.5 text-left text-sm text-ink-2 transition hover:border-accent hover:text-ink"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                {m.role === "assistant" && (
                  <span className="mr-2 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                    <Bot size={15} aria-hidden />
                  </span>
                )}
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    m.role === "user" ? "bg-accent text-accent-ink" : "bg-surface-2 text-ink"
                  }`}
                >
                  {m.content ? (
                    m.role === "assistant" ? <Markdown text={m.content} /> : m.content
                  ) : (
                    <span className="inline-flex gap-1" aria-label="Thinking">
                      <span className="typing-dot">●</span>
                      <span className="typing-dot">●</span>
                      <span className="typing-dot">●</span>
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-end gap-2 border-t border-line p-3"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            disabled={!aiReady}
            placeholder={aiReady ? "Ask about your money…" : "AI not configured"}
            className="max-h-32 min-h-[42px] flex-1 resize-none rounded-xl border border-line bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent"
          />
          {streaming ? (
            <Button type="button" variant="soft" onClick={() => abortRef.current?.abort()} aria-label="Stop">
              <Square size={15} />
            </Button>
          ) : (
            <Button type="submit" disabled={!input.trim() || !aiReady} aria-label="Send">
              <ArrowUp size={16} />
            </Button>
          )}
        </form>
      </Card>
    </div>
  );
}

/** Minimal, safe markdown: **bold**, *italic*, bullet / numbered lists, paragraphs. No HTML injection. */
function Markdown({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-2">
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        const isList = lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l) || !l.trim());
        if (isList) {
          const ordered = /^\s*\d+[.)]/.test(lines[0]);
          const items = lines.filter((l) => l.trim()).map((l) => l.replace(/^\s*([-*•]|\d+[.)])\s+/, ""));
          const List = ordered ? "ol" : "ul";
          return (
            <List key={i} className={`${ordered ? "list-decimal" : "list-disc"} space-y-1 pl-5`}>
              {items.map((it, j) => (
                <li key={j}>
                  <Inline text={it} />
                </li>
              ))}
            </List>
          );
        }
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <Inline text={l.replace(/^#{1,6}\s+/, "")} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (/^\*\*[^*]+\*\*$/.test(p)) return <strong key={i}>{p.slice(2, -2)}</strong>;
        if (/^(\*[^*]+\*|_[^_]+_)$/.test(p)) return <em key={i}>{p.slice(1, -1)}</em>;
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}
